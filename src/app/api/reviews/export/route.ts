/** CSV export of reviews (Pro feature, checked server-side). Respects the list filters. */
import { getWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { applyReviewFilters, pickFilters } from "@/lib/review-query";

function csvCell(v: unknown) {
  const s = v === null || v === undefined ? "" : String(v);
  // Neutralise spreadsheet formula injection.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const ws = await getWorkspace();
  if (!ws) return new Response("Sign in required", { status: 401 });
  if (!ws.can("export")) return new Response("Review export is available on the Pro plan.", { status: 403 });
  const sp = Object.fromEntries(new URL(request.url).searchParams.entries());
  const supabase = await createClient();
  const rows: Record<string, unknown>[] = [];
  for (let page = 0; page < 20; page++) {
    const base = supabase
      .from("reviews")
      .select("created_at, customer_name, rating, sentiment, mode, content, internal_note, campaign:campaigns(name), analysis:review_ai_analyses(summary, topics)")
      .eq("business_id", ws.business.id);
    const { data, error } = await applyReviewFilters(base, pickFilters(sp)).order("created_at", { ascending: false }).range(page * 1000, page * 1000 + 999);
    if (error) return new Response("Export failed", { status: 500 });
    rows.push(...((data ?? []) as Record<string, unknown>[]));
    if ((data?.length ?? 0) < 1000) break;
  }
  const header = ["Date", "Customer", "Rating", "Sentiment", "Campaign", "Mode", "Feedback", "AI summary", "Topics", "Internal note"];
  const lines = rows.map((r) => {
    const a = r.analysis as { summary?: string; topics?: { name: string }[] } | null;
    return [
      r.created_at, r.customer_name, r.rating, r.sentiment, (r.campaign as { name?: string } | null)?.name, r.mode, r.content,
      a?.summary, (a?.topics ?? []).map((t) => t.name).join("; "), r.internal_note,
    ].map(csvCell).join(",");
  });
  const body = "﻿" + [header.map(csvCell).join(","), ...lines].join("\r\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="reviews-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
