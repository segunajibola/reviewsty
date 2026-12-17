/**
 * Monthly performance report: built ONLY from stored submissions, analyses
 * and follow-ups for the chosen month (Africa/Lagos calendar month).
 * Rules:
 * - Averages and percentages need at least MIN_SAMPLE reviews.
 * - A month-on-month comparison is only made when BOTH months have at least
 *   MIN_SAMPLE reviews; otherwise the report says there isn't enough data.
 * - Nothing is estimated, projected or written by AI.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MIN_SAMPLE } from "@/lib/constants";
import { shareOrNull } from "@/lib/analytics";

export interface MonthStats {
  month: string; // YYYY-MM
  label: string;
  reviews: number;
  rated: number;
  avgRating: number | null; // null when rated < MIN_SAMPLE
  analyzed: number;
  positivePct: number | null;
  negativePct: number | null;
  negative: number;
  positive: number;
}

export interface MonthlyReport {
  businessName: string;
  generatedAt: string;
  current: MonthStats;
  previous: MonthStats;
  comparable: boolean;
  complaints: { topic: string; mentions: number }[];
  compliments: { topic: string; mentions: number }[];
  campaigns: { name: string; visits: number; submissions: number }[];
  followUps: { opened: number; resolved: number; stillOpen: number } | null;
  minSample: number;
}

/** Start of a Lagos calendar month as an ISO instant (Lagos is UTC+1, no DST). */
export function lagosMonthStart(month: string) {
  return new Date(`${month}-01T00:00:00+01:00`);
}

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function currentLagosMonth(now = new Date()) {
  const lagos = new Date(now.getTime() + 3600_000);
  return `${lagos.getUTCFullYear()}-${String(lagos.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthLabel(month: string) {
  return lagosMonthStart(month).toLocaleDateString("en-NG", { month: "long", year: "numeric", timeZone: "Africa/Lagos" });
}

export function isValidMonth(v: unknown): v is string {
  return typeof v === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(v);
}

type Ov = { total: number; rated: number; avg_rating: number | null; analyzed: number; positive: number; negative: number };

async function stats(supabase: SupabaseClient, businessId: string, month: string): Promise<MonthStats> {
  const from = lagosMonthStart(month).toISOString();
  const to = lagosMonthStart(shiftMonth(month, 1)).toISOString();
  const { data } = await supabase.rpc("analytics_overview", { p_business: businessId, p_from: from, p_to: to });
  const o = (data ?? { total: 0, rated: 0, avg_rating: null, analyzed: 0, positive: 0, negative: 0 }) as Ov;
  const rated = Number(o.rated);
  return {
    month,
    label: monthLabel(month),
    reviews: Number(o.total),
    rated,
    avgRating: rated >= MIN_SAMPLE && o.avg_rating !== null ? Math.round(Number(o.avg_rating) * 10) / 10 : null,
    analyzed: Number(o.analyzed),
    positive: Number(o.positive),
    negative: Number(o.negative),
    positivePct: shareOrNull(Number(o.positive), Number(o.analyzed)),
    negativePct: shareOrNull(Number(o.negative), Number(o.analyzed)),
  };
}

export async function buildMonthlyReport(
  supabase: SupabaseClient,
  opts: { businessId: string; businessName: string; month: string; followUps: boolean },
): Promise<MonthlyReport> {
  const { businessId, month } = opts;
  const from = lagosMonthStart(month).toISOString();
  const to = lagosMonthStart(shiftMonth(month, 1)).toISOString();
  const range = { p_business: businessId, p_from: from, p_to: to };

  const [current, previous, neg, pos, camps, fu] = await Promise.all([
    stats(supabase, businessId, month),
    stats(supabase, businessId, shiftMonth(month, -1)),
    supabase.rpc("analytics_topics", { ...range, p_sentiment: "negative", p_limit: 5 }),
    supabase.rpc("analytics_topics", { ...range, p_sentiment: "positive", p_limit: 5 }),
    supabase.rpc("analytics_campaigns", range),
    opts.followUps
      ? Promise.all([
          supabase.from("reviews").select("id", { count: "exact", head: true }).eq("business_id", businessId).not("attention_status", "is", null).gte("created_at", from).lt("created_at", to),
          supabase.from("reviews").select("id", { count: "exact", head: true }).eq("business_id", businessId).eq("attention_status", "resolved").gte("resolved_at", from).lt("resolved_at", to),
          supabase.from("reviews").select("id", { count: "exact", head: true }).eq("business_id", businessId).eq("attention_status", "open").lt("created_at", to),
        ])
      : Promise.resolve(null),
  ]);

  const topics = (d: unknown) => ((d ?? []) as { topic: string; mentions: number }[]).map((t) => ({ topic: t.topic, mentions: Number(t.mentions) }));
  return {
    businessName: opts.businessName,
    generatedAt: new Date().toISOString(),
    current,
    previous,
    comparable: current.reviews >= MIN_SAMPLE && previous.reviews >= MIN_SAMPLE,
    complaints: topics(neg.data),
    compliments: topics(pos.data),
    campaigns: ((camps.data ?? []) as { name: string; visits: number; submissions: number }[])
      .map((c) => ({ name: c.name, visits: Number(c.visits), submissions: Number(c.submissions) }))
      .filter((c) => c.visits || c.submissions),
    followUps: fu ? { opened: fu[0].count ?? 0, resolved: fu[1].count ?? 0, stillOpen: fu[2].count ?? 0 } : null,
    minSample: MIN_SAMPLE,
  };
}

/** "+0.3", "-12 points", or null when not comparable. */
export function delta(a: number | null, b: number | null, comparable: boolean, unit = "") {
  if (!comparable || a === null || b === null) return null;
  const d = Math.round((a - b) * 10) / 10;
  return `${d > 0 ? "+" : ""}${d}${unit}`;
}
