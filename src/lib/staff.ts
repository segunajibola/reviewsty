/**
 * Staff mentions (Business plan).
 *
 * Integrity rules:
 * - Only names the owner added (or their listed spellings) are looked for.
 *   Nothing is inferred: "the waiter" or "the lady at the counter" is never
 *   turned into a person.
 * - A mention is recorded only when the name appears as a whole word in the
 *   customer's own sentence; that exact sentence is kept as evidence.
 * - The tone comes from that sentence alone (keyword rules + rating), so it
 *   is labelled as an automatic estimate in the UI.
 * - The database re-checks that the name appears in the review text.
 */
import { sentencePolarity, splitSentences } from "@/lib/ai/fallback";
import type { Sentiment } from "@/types/db";

export interface StaffEntry {
  id: string;
  name: string;
  aliases: string[];
}

export interface StaffMention {
  staffId: string;
  nameMentioned: string;
  sentiment: Sentiment;
  quote: string;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function findName(sentence: string, names: string[]) {
  for (const n of names) {
    const name = n.trim();
    if (name.length < 2) continue;
    // Whole word, case-insensitive, Unicode letters around it don't count as a boundary.
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${escape(name)})(?=$|[^\\p{L}\\p{N}])`, "iu");
    const m = re.exec(sentence);
    if (m) return m[2];
  }
  return null;
}

export function extractStaffMentions(content: string, staff: StaffEntry[], rating: number | null): StaffMention[] {
  // Customer answers only: form questions end with "?".
  const sentences = splitSentences(content).filter((s) => !/\?\s*$/.test(s));
  const out: StaffMention[] = [];
  for (const person of staff) {
    const names = [person.name, ...person.aliases].sort((a, b) => b.length - a.length);
    const hits: { name: string; sentence: string; score: number }[] = [];
    for (const sentence of sentences) {
      const found = findName(sentence, names);
      if (found) hits.push({ name: found, sentence, score: sentencePolarity(sentence) });
    }
    if (!hits.length) continue;
    let score = hits.reduce((a, h) => a + Math.sign(h.score), 0);
    const pos = hits.some((h) => h.score > 0);
    const neg = hits.some((h) => h.score < 0);
    // With no clear words either way, a very low/high rating tips it slightly.
    if (score === 0 && !pos && !neg && rating) score = rating >= 5 ? 1 : rating <= 1 ? -1 : 0;
    const sentiment: Sentiment = pos && neg ? "mixed" : score > 0 ? "positive" : score < 0 ? "negative" : "neutral";
    const best = hits.find((h) => Math.sign(h.score) === Math.sign(score)) ?? hits[0];
    out.push({ staffId: person.id, nameMentioned: best.name, sentiment, quote: best.sentence.slice(0, 400) });
  }
  return out;
}

/** Fewer than this many reviews mentioning someone is shown as "not enough to judge". */
export const STAFF_MIN_SAMPLE = 5;
