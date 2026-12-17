import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Download, MessageSquareText, Quote, Sparkles } from "lucide-react";
import { growthReady, requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/app/bits";
import { ReviewList, reviewListSelect, type ReviewListItem } from "@/components/app/review-list";
import { ActionButton } from "@/components/app/action-button";
import { analyzePendingReviews } from "@/app/actions/reviews";
import { applyReviewFilters, pickFilters } from "@/lib/review-query";
import { ReviewFilters } from "./filters";

export const metadata: Metadata = { title: "Reviews" };
const PAGE_SIZE = 25;

export default async function ReviewsPage({ searchParams }: PageProps<"/reviews">) {
  const ws = await requireWorkspace();
  const sp = await searchParams;
  const filters = pickFilters(sp);
  if (!growthReady(ws)) filters.attention = undefined;
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : 1) || 1);
  const supabase = await createClient();

  const base = supabase.from("reviews").select(reviewListSelect(growthReady(ws)), { count: "exact" }).eq("business_id", ws.business.id);
  const { data, count, error } = await applyReviewFilters(base, filters)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const [{ data: campaigns }, { count: pending }, { count: total }] = await Promise.all([
    supabase.from("campaigns").select("id, name").eq("business_id", ws.business.id).order("created_at", { ascending: false }),
    supabase.from("reviews").select("id", { count: "exact", head: true }).eq("business_id", ws.business.id).in("analysis_status", ["pending", "failed"]),
    supabase.from("reviews").select("id", { count: "exact", head: true }).eq("business_id", ws.business.id),
  ]);
  const reviews = (data ?? []) as unknown as ReviewListItem[];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]);

  return (
    <>
      <PageHeader
        title="Reviews"
        description="All feedback is private to your business. Negative feedback is never hidden."
        actions={
          <>
            <Link href="/reviews/testimonials" className={buttonVariants({ variant: "outline", size: "sm" })}><Quote /> Testimonials</Link>
            {ws.can("export") ? (
              <a href={`/api/reviews/export?${qs.toString()}`} className={buttonVariants({ variant: "outline", size: "sm" })}><Download /> Export CSV</a>
            ) : (
              <Link href="/billing" className={buttonVariants({ variant: "outline", size: "sm" })} title="Review export is on the Pro plan"><Download /> Export (Pro)</Link>
            )}
          </>
        }
      />
      {(pending ?? 0) > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
          <span>{pending} review{pending === 1 ? " is" : "s are"} waiting for analysis.</span>
          <ActionButton size="sm" variant="outline" action={analyzePendingReviews}><Sparkles /> Analyse now</ActionButton>
        </div>
      )}
      <Suspense>
        <ReviewFilters campaigns={(campaigns ?? []) as { id: string; name: string }[]} followUps={growthReady(ws)} />
      </Suspense>
      {error ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">Couldn&apos;t load reviews. Try a simpler search.</p>
      ) : reviews.length === 0 ? (
        <EmptyState
          icon={MessageSquareText}
          title={total ? "No reviews match these filters" : "No reviews yet"}
          description={total ? "Try clearing some filters." : "Share a campaign link or QR code. New feedback appears here as soon as it's submitted."}
          action={!total ? <Link href="/campaigns" className={buttonVariants()}>Go to campaigns</Link> : undefined}
        />
      ) : (
        <div className="rounded-xl border bg-card">
          <ReviewList reviews={reviews} />
          <div className="flex items-center justify-between border-t px-4 py-2 text-sm text-muted-foreground">
            <span>{count} review{count === 1 ? "" : "s"}</span>
            <div className="flex gap-2">
              {page > 1 && <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={`/reviews?${new URLSearchParams({ ...Object.fromEntries(qs), page: String(page - 1) })}`}>Previous</Link>}
              <span className="self-center">Page {page} of {pages}</span>
              {page < pages && <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={`/reviews?${new URLSearchParams({ ...Object.fromEntries(qs), page: String(page + 1) })}`}>Next</Link>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
