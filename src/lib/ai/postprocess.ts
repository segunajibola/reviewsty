/**
 * Deterministic checks applied to AI output BEFORE it is saved. These are
 * what make the integrity rules hold even if the model misbehaves:
 *   - evidence counts are computed from verified review refs, never taken from the model;
 *   - quotes must appear verbatim in the cited review or they are dropped;
 *   - one or two reviews are an "observation", never a "trend", and priority is capped;
 *   - conversation transcripts are HMAC-signed so assistant turns can't be forged.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { ConversationMessage, Priority } from "@/types/db";
import type { InsightsOutput, ReviewAnalysisOutput } from "@/lib/ai/schemas";

// ----------------------------------------------------------------- text helpers
export function normalizeForMatch(s: string) {
  return s
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when `quote` appears in `text` (ignoring case, punctuation and spacing). */
export function quoteAppearsIn(quote: string, text: string) {
  const q = normalizeForMatch(quote);
  if (q.length < 3) return false;
  return normalizeForMatch(text).includes(q);
}

export function normalizeTopic(name: string) {
  return name.toLowerCase().replace(/[^\p{L}\p{N} &/-]+/gu, "").replace(/\s+/g, " ").trim().slice(0, 40);
}

function dedupeStrings(list: string[], max: number) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const v = raw.trim();
    const k = v.toLowerCase();
    if (!v || seen.has(k)) continue;
    seen.add(k);
    out.push(v);
    if (out.length >= max) break;
  }
  return out;
}

// ----------------------------------------------------------------- per-review analysis
export function cleanAnalysis(a: ReviewAnalysisOutput): ReviewAnalysisOutput {
  const topicMap = new Map<string, ReviewAnalysisOutput["topics"][number]>();
  for (const t of a.topics) {
    const name = normalizeTopic(t.name);
    if (name && !topicMap.has(name)) topicMap.set(name, { name, sentiment: t.sentiment });
  }
  const catMap = new Map<string, ReviewAnalysisOutput["categories"][number]>();
  for (const c of a.categories) if (!catMap.has(c.category)) catMap.set(c.category, c);
  return {
    ...a,
    summary: a.summary.trim(),
    topics: [...topicMap.values()].slice(0, 8),
    compliments: dedupeStrings(a.compliments, 6),
    complaints: dedupeStrings(a.complaints, 6),
    experience_issues: dedupeStrings(a.experience_issues, 6),
    opportunities: dedupeStrings(a.opportunities, 4),
    categories: [...catMap.values()],
  };
}

// ----------------------------------------------------------------- insights
export const TREND_MIN_REVIEWS = 3;

export function capPriority(priority: Priority, evidenceCount: number): Priority {
  if (evidenceCount <= 1) return "low";
  if (evidenceCount < TREND_MIN_REVIEWS && priority === "high") return "medium";
  return priority;
}

export interface ProcessedInsight {
  existingId: string | null;
  kind: "problem" | "opportunity" | "strength";
  scope: "trend" | "observation";
  title: string;
  explanation: string;
  assumptions: string;
  suggested_next_step: string;
  priority: Priority;
  category: InsightsOutput["insights"][number]["category"];
  reviewIds: string[];
  quotes: Map<string, string>; // reviewId -> verified quote
  evidence_count: number;
}

export function processInsights(
  output: InsightsOutput,
  reviewsByRef: Map<string, { id: string; text: string }>,
  existingByRef: Map<string, { id: string; title: string }>,
): ProcessedInsight[] {
  const results: ProcessedInsight[] = [];
  const usedExisting = new Set<string>();
  const seenTitles = new Set<string>();

  for (const ins of output.insights) {
    const reviewIds = [...new Set(ins.review_refs.map((r) => reviewsByRef.get(r.trim().toUpperCase())?.id).filter(Boolean) as string[])];
    if (!reviewIds.length) continue; // no verifiable evidence -> never saved

    const quotes = new Map<string, string>();
    for (const q of ins.quotes) {
      const rev = reviewsByRef.get(q.ref.trim().toUpperCase());
      if (rev && reviewIds.includes(rev.id) && !quotes.has(rev.id) && quoteAppearsIn(q.quote, rev.text)) {
        quotes.set(rev.id, q.quote.trim());
      }
    }

    let existingId: string | null = null;
    if (ins.existing_ref) {
      const ex = existingByRef.get(ins.existing_ref.trim().toUpperCase());
      if (ex && !usedExisting.has(ex.id)) existingId = ex.id;
    }
    // Title-level de-duplication against existing insights and within this batch.
    const titleKey = normalizeForMatch(ins.title);
    if (!existingId) {
      for (const ex of existingByRef.values()) {
        if (!usedExisting.has(ex.id) && normalizeForMatch(ex.title) === titleKey) existingId = ex.id;
      }
    }
    if (seenTitles.has(titleKey)) continue;
    seenTitles.add(titleKey);
    if (existingId) usedExisting.add(existingId);

    const count = reviewIds.length;
    results.push({
      existingId,
      kind: ins.kind,
      scope: count >= TREND_MIN_REVIEWS ? "trend" : "observation",
      title: ins.title.trim(),
      explanation: ins.explanation.trim(),
      assumptions: ins.assumptions.trim(),
      suggested_next_step: ins.suggested_next_step.trim(),
      priority: ins.kind === "strength" ? (count >= TREND_MIN_REVIEWS ? "medium" : "low") : capPriority(ins.priority, count),
      category: ins.category,
      reviewIds,
      quotes,
      evidence_count: count,
    });
  }
  return results;
}

// ----------------------------------------------------------------- conversation
export function countFollowUps(messages: ConversationMessage[]) {
  // The first assistant message is the fixed opener, not a follow-up.
  return Math.max(0, messages.filter((m) => m.role === "assistant").length - 1);
}

function transcriptPayload(slug: string, messages: ConversationMessage[]) {
  return JSON.stringify([slug, messages.filter((m) => m.role === "assistant").map((m) => m.content)]);
}

export function signTranscript(secret: string, slug: string, messages: ConversationMessage[]) {
  return createHmac("sha256", secret).update(transcriptPayload(slug, messages)).digest("base64url");
}

/**
 * Verifies that every assistant message in the transcript was produced by
 * our server (the opener is fixed; follow-ups are covered by the signature).
 */
export function verifyTranscript(secret: string, slug: string, messages: ConversationMessage[], opener: string, sig: string | undefined) {
  const assistant = messages.filter((m) => m.role === "assistant");
  if (!assistant.length || assistant[0].content !== opener || messages[0]?.role !== "assistant") return false;
  if (assistant.length === 1) return true; // only the opener so far
  if (!sig) return false;
  const expected = Buffer.from(signTranscript(secret, slug, messages));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// ----------------------------------------------------------------- learning links
/** A SEARCH link for a suggested topic. Never a claimed specific resource. */
export function searchUrl(type: string, query: string) {
  const q = encodeURIComponent(query.trim().slice(0, 120));
  switch (type) {
    case "video":
    case "tutorial":
      return `https://www.youtube.com/results?search_query=${q}`;
    case "course":
      return `https://www.coursera.org/search?query=${q}`;
    case "book":
      return `https://www.google.com/search?tbm=bks&q=${q}`;
    default:
      return `https://www.google.com/search?q=${q}`;
  }
}

export function bookSearchUrl(title: string, author: string | null) {
  return searchUrl("book", [title, author].filter(Boolean).join(" "));
}

// ----------------------------------------------------------------- testimonials
/** Reject polished drafts that grew suspiciously (a sign of added claims). */
export function polishLooksFaithful(original: string, polished: string) {
  return polished.length <= Math.max(original.length * 1.25 + 40, 80);
}
