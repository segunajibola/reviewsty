/** Parse review filters from search params (shared by list page and CSV export). */
export interface ReviewFilterParams {
  q?: string;
  sentiment?: string;
  campaign?: string;
  rating?: string;
  from?: string;
  to?: string;
  archived?: string;
  /** "open" | "resolved" (needs migration 8). */
  attention?: string;
}

const isDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isUuid = (v?: string) => !!v && /^[0-9a-f-]{36}$/i.test(v);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyReviewFilters<Q extends { eq: any; is: any; gte: any; lt: any; textSearch: any }>(query: Q, f: ReviewFilterParams): Q {
  let q = query;
  q = q.eq("is_archived", f.archived === "only");
  if (f.sentiment && ["positive", "neutral", "negative", "mixed"].includes(f.sentiment)) q = q.eq("sentiment", f.sentiment);
  if (isUuid(f.campaign)) q = q.eq("campaign_id", f.campaign);
  if (f.rating === "none") q = q.is("rating", null);
  else if (f.rating && /^[1-5]$/.test(f.rating)) q = q.eq("rating", Number(f.rating));
  // Dates are interpreted in Africa/Lagos (UTC+1).
  if (isDate(f.from)) q = q.gte("created_at", `${f.from}T00:00:00+01:00`);
  if (isDate(f.to)) q = q.lt("created_at", new Date(new Date(`${f.to}T00:00:00+01:00`).getTime() + 86400000).toISOString());
  if (f.attention === "open" || f.attention === "resolved") q = q.eq("attention_status", f.attention);
  const text = f.q?.trim().slice(0, 100);
  if (text) q = q.textSearch("search", text, { type: "websearch", config: "simple" });
  return q;
}

export function pickFilters(sp: Record<string, string | string[] | undefined>): ReviewFilterParams {
  const g = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  return { q: g("q"), sentiment: g("sentiment"), campaign: g("campaign"), rating: g("rating"), from: g("from"), to: g("to"), archived: g("archived"), attention: g("attention") };
}
