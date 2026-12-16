/**
 * Pure analytics helpers (unit tested). Scores are only produced when there is
 * enough data; otherwise the UI shows "Not enough data yet".
 */
import { MIN_SAMPLE } from "@/lib/constants";

export type RangeKey = "30d" | "90d" | "12m" | "all" | "custom";

export interface DateRange {
  key: RangeKey;
  from: Date;
  to: Date;
  label: string;
}

const DAY = 86400000;

export function parseRange(sp: { range?: string; from?: string; to?: string }, now = new Date()): DateRange {
  const to = new Date(now.getTime() + DAY); // include today
  const isDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(v).getTime());
  if (sp.range === "custom" && isDate(sp.from) && isDate(sp.to) && sp.from! <= sp.to!) {
    return {
      key: "custom",
      from: new Date(`${sp.from}T00:00:00+01:00`),
      to: new Date(new Date(`${sp.to}T00:00:00+01:00`).getTime() + DAY),
      label: `${sp.from} → ${sp.to}`,
    };
  }
  switch (sp.range) {
    case "30d":
      return { key: "30d", from: new Date(now.getTime() - 30 * DAY), to, label: "Last 30 days" };
    case "12m":
      return { key: "12m", from: new Date(now.getTime() - 365 * DAY), to, label: "Last 12 months" };
    case "all":
      return { key: "all", from: new Date("2000-01-01T00:00:00Z"), to, label: "All time" };
    default:
      return { key: "90d", from: new Date(now.getTime() - 90 * DAY), to, label: "Last 90 days" };
  }
}

/** Every month between two dates as YYYY-MM-01 (for gap-free charts). */
export function monthsBetween(from: Date, to: Date, max = 36) {
  const out: string[] = [];
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
  while (d < to && out.length < max) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return out;
}

export interface CategoryCounts {
  positive: number;
  neutral: number;
  negative: number;
  mentions: number;
}

/**
 * Category score, 0-100: share of mentions that are positive, with neutral or
 * mixed mentions counted as half. Null below the minimum sample.
 */
export function categoryScore(c: CategoryCounts | undefined, minSample = MIN_SAMPLE): number | null {
  if (!c || c.mentions < minSample) return null;
  return Math.round((100 * (c.positive + 0.5 * c.neutral)) / c.mentions);
}

/** Overall satisfaction from star ratings: (average - 1) / 4 * 100. Null below the minimum sample. */
export function satisfactionScore(avgRating: number | null, rated: number, minSample = MIN_SAMPLE): number | null {
  if (avgRating === null || rated < minSample) return null;
  return Math.round(((avgRating - 1) / 4) * 100);
}

export function shareOrNull(part: number, whole: number, minSample = MIN_SAMPLE) {
  if (whole < minSample) return null;
  return Math.round((part / whole) * 100);
}
