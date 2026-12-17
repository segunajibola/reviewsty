const TZ = "Africa/Lagos";

export function formatDate(value: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, ...opts }).format(d);
}

export function formatDateTime(value: string | Date | null | undefined) {
  return formatDate(value, { dateStyle: "medium", timeStyle: "short" });
}

export function formatMonth(value: string) {
  // value like "2026-12-01"
  const d = new Date(value + (value.length === 10 ? "T12:00:00Z" : ""));
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, month: "short", year: "2-digit" }).format(d);
}

export function timeAgo(value: string | Date) {
  const d = typeof value === "string" ? new Date(value) : value;
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(d);
}

export function pct(part: number, whole: number) {
  if (!whole) return 0;
  return Math.round((part / whole) * 100);
}

/**
 * The customer's own words for a one-line preview. Form reviews are stored as
 * "question\nanswer" blocks, so the question lines are dropped; chat reviews
 * are already just the customer's messages.
 */
export function answerExcerpt(content: string, mode?: string | null) {
  const blocks = content.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const parts = mode === "conversation" ? blocks : blocks.map((b) => (b.includes("\n") ? b.slice(b.indexOf("\n") + 1) : b));
  return parts.join(" · ").replace(/\s*\n+\s*/g, " ").trim();
}

export function truncate(text: string, n: number) {
  return text.length > n ? text.slice(0, n - 1).trimEnd() + "…" : text;
}

export function plural(n: number, one: string, many = one + "s") {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

/** First day of next month in Africa/Lagos (matches app.current_period_reset_at()). */
export function nextUsageReset(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit" }).formatToParts(now);
  const y = Number(parts.find((p) => p.type === "year")!.value);
  const m = Number(parts.find((p) => p.type === "month")!.value); // 1-12
  // Midnight Lagos (UTC+1, no DST) on the 1st of next month.
  return new Date(Date.UTC(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 1, -1));
}

/** An upper bound that includes everything created today (for range queries). */
export function endOfToday() {
  return new Date(Date.now() + 86400000).toISOString();
}
