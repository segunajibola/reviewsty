/**
 * Deterministic insight builder used when AI is unavailable. Groups analysed
 * reviews by scorecard category. Every number is a real count of reviews.
 */
import type { ScorecardCategory } from "@/types/db";
import { CATEGORY_PROBLEM_TITLE, CATEGORY_STRENGTH_TITLE } from "@/lib/ai/fallback";
import { quoteAppearsIn, type ProcessedInsight, TREND_MIN_REVIEWS, capPriority } from "@/lib/ai/postprocess";

export interface AnalysedReviewRow {
  id: string;
  content: string;
  categories: { category: ScorecardCategory; sentiment: string }[];
  complaints: string[];
  compliments: string[];
}

const LABEL: Record<ScorecardCategory, string> = {
  delivery: "delivery or fulfilment",
  communication: "communication",
  customer_service: "customer service",
  quality: "product or service quality",
  pricing_value: "pricing or value",
};

export function buildFallbackInsights(rows: AnalysedReviewRow[], existing: { id: string; title: string }[]): ProcessedInsight[] {
  const out: ProcessedInsight[] = [];
  const cats = Object.keys(LABEL) as ScorecardCategory[];
  for (const cat of cats) {
    const neg = rows.filter((r) => r.categories.some((c) => c.category === cat && (c.sentiment === "negative" || c.sentiment === "mixed")));
    const pos = rows.filter((r) => r.categories.some((c) => c.category === cat && c.sentiment === "positive"));

    const make = (kind: "problem" | "strength", list: AnalysedReviewRow[], title: string): ProcessedInsight => {
      const quotes = new Map<string, string>();
      for (const r of list.slice(0, 5)) {
        const q = (kind === "problem" ? r.complaints : r.compliments).find((x) => quoteAppearsIn(x, r.content));
        if (q) quotes.set(r.id, q);
      }
      const n = list.length;
      const single = n === 1;
      return {
        existingId: existing.find((e) => e.title === title)?.id ?? null,
        kind,
        scope: n >= TREND_MIN_REVIEWS ? "trend" : "observation",
        title,
        explanation: single
          ? `One review mentions ${LABEL[cat]} ${kind === "problem" ? "negatively" : "positively"}. This is a single observation, not yet a trend.`
          : `${n} reviews mention ${LABEL[cat]} ${kind === "problem" ? "negatively or with mixed feelings" : "positively"}.`,
        assumptions: "Detected by keyword matching, which can misread context. Read the supporting reviews to confirm.",
        suggested_next_step:
          kind === "problem" ? `Read the ${single ? "review" : "reviews"} below and decide on one change to try.` : "Keep doing this and consider asking these customers for a testimonial.",
        priority: kind === "strength" ? "low" : capPriority(n >= 5 ? "high" : "medium", n),
        category: cat,
        reviewIds: list.map((r) => r.id),
        quotes,
        evidence_count: n,
      };
    };

    if (neg.length >= 1) out.push(make("problem", neg, CATEGORY_PROBLEM_TITLE[cat]));
    if (pos.length >= TREND_MIN_REVIEWS) out.push(make("strength", pos, CATEGORY_STRENGTH_TITLE[cat]));
  }
  return out;
}
