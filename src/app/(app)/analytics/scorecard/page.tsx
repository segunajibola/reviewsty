import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader, Section, SentimentBadge, UpgradeCard } from "@/components/app/bits";
import { ScoreTrendChart } from "@/components/charts/charts";
import { RangeFilter } from "@/components/charts/range-filter";
import { categoryScore, monthsBetween, parseRange, satisfactionScore, type CategoryCounts } from "@/lib/analytics";
import { CATEGORY_LABEL, MIN_SAMPLE, SCORECARD_CATEGORIES } from "@/lib/constants";
import { formatDate, formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ScorecardCategory, Sentiment } from "@/types/db";

export const metadata: Metadata = { title: "Scorecard" };

type CountRow = CategoryCounts & { category: string };
type MonthRow = CountRow & { month: string };

function ScoreTile({ label, score, detail, href, active }: { label: string; score: number | null; detail: string; href?: string; active?: boolean }) {
  const body = (
    <div className={cn("h-full rounded-xl border bg-card p-4 transition-colors", href && "hover:border-foreground/20", active && "border-primary ring-1 ring-primary")}>
      <p className="text-sm text-muted-foreground">{label}</p>
      {score === null ? (
        <p className="mt-2 text-base font-medium text-muted-foreground">Not enough data yet</p>
      ) : (
        <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{score}<span className="text-base font-normal text-muted-foreground"> / 100</span></p>
      )}
      {score !== null && (
        <div className="mt-2 h-1.5 rounded-full bg-muted" aria-hidden><div className="h-full rounded-full bg-primary" style={{ width: `${score}%` }} /></div>
      )}
      <p className="mt-2 text-xs text-muted-foreground">{detail}</p>
    </div>
  );
  return href ? <Link href={href} scroll={false}>{body}</Link> : body;
}

export default async function ScorecardPage({ searchParams }: PageProps<"/analytics/scorecard">) {
  const ws = await requireWorkspace();
  const sp = await searchParams;
  const header = (
    <PageHeader
      title="Business scorecard"
      description="How customers rate each part of your business, based only on what they actually said."
      actions={<Link href="/analytics" className={buttonVariants({ variant: "outline", size: "sm" })}><ArrowLeft /> Analytics</Link>}
    />
  );
  if (!ws.can("scorecard")) return <>{header}<UpgradeCard feature="scorecard" /></>;

  const range = parseRange({ range: (sp.range as string) ?? "12m", from: sp.from as string, to: sp.to as string });
  const selected = SCORECARD_CATEGORIES.includes(sp.category as ScorecardCategory) ? (sp.category as ScorecardCategory) : null;
  const p = { p_business: ws.business.id, p_from: range.from.toISOString(), p_to: range.to.toISOString() };
  const supabase = await createClient();
  const [counts, monthly, overview, detail] = await Promise.all([
    supabase.rpc("scorecard_counts", p),
    supabase.rpc("scorecard_monthly", p),
    supabase.rpc("analytics_overview", p),
    selected ? supabase.rpc("scorecard_reviews", { ...p, p_category: selected }) : Promise.resolve({ data: [] }),
  ]);
  const byCat = new Map(((counts.data ?? []) as CountRow[]).map((r) => [r.category, { positive: Number(r.positive), neutral: Number(r.neutral), negative: Number(r.negative), mentions: Number(r.mentions) }]));
  const ov = (overview.data ?? {}) as { rated?: number; avg_rating?: number | null; total?: number };
  const overall = satisfactionScore(ov.avg_rating != null ? Number(ov.avg_rating) : null, Number(ov.rated ?? 0));

  const monthRows = (monthly.data ?? []) as MonthRow[];
  const firstMonth = range.key === "all" && monthRows.length ? new Date(monthRows.map((m) => m.month).sort()[0]) : range.from;
  const trend = monthsBetween(firstMonth, range.to).map((m) => {
    const row: Record<string, string | number | null> = { label: formatMonth(m) };
    for (const c of SCORECARD_CATEGORIES) {
      const r = monthRows.find((x) => x.month === m && x.category === c);
      row[c] = categoryScore(r && { positive: Number(r.positive), neutral: Number(r.neutral), negative: Number(r.negative), mentions: Number(r.mentions) });
    }
    return row;
  });
  const hasTrend = trend.some((r) => SCORECARD_CATEGORIES.some((c) => r[c] !== null));
  const qs = (extra: Record<string, string>) => {
    const n = new URLSearchParams();
    for (const k of ["range", "from", "to"]) if (sp[k]) n.set(k, String(sp[k]));
    Object.entries(extra).forEach(([k, v]) => n.set(k, v));
    return `/analytics/scorecard?${n}`;
  };

  return (
    <>
      {header}
      <Suspense><RangeFilter current={range.key} /></Suspense>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SCORECARD_CATEGORIES.map((c) => {
          const counts = byCat.get(c);
          const mentions = counts?.mentions ?? 0;
          return (
            <ScoreTile
              key={c}
              label={CATEGORY_LABEL[c]}
              score={categoryScore(counts)}
              active={selected === c}
              href={qs({ category: c })}
              detail={mentions >= MIN_SAMPLE ? `${counts!.positive} positive · ${counts!.neutral} mixed/neutral · ${counts!.negative} negative` : `${mentions} of ${MIN_SAMPLE} reviews needed`}
            />
          );
        })}
        <ScoreTile
          label="Overall customer satisfaction"
          score={overall}
          detail={Number(ov.rated ?? 0) >= MIN_SAMPLE ? `From ${ov.rated} star ratings (average ${Number(ov.avg_rating).toFixed(2)})` : `${ov.rated ?? 0} of ${MIN_SAMPLE} star ratings needed`}
        />
      </div>

      {selected && (
        <Section title={`What customers said about ${CATEGORY_LABEL[selected].toLowerCase()}`} description={range.label} actions={<Link href={qs({})} scroll={false} className="text-sm text-muted-foreground hover:underline">Close</Link>} className="mb-6">
          {((detail.data ?? []) as { review_id: string; sentiment: Sentiment; created_at: string; summary: string | null }[]).length === 0 ? (
            <p className="text-sm text-muted-foreground">No analysed reviews mention this category in the selected period.</p>
          ) : (
            <ul className="divide-y">
              {((detail.data ?? []) as { review_id: string; sentiment: Sentiment; created_at: string; summary: string | null }[]).map((r) => (
                <li key={r.review_id} className="flex items-start justify-between gap-3 py-2.5">
                  <Link href={`/reviews/${r.review_id}`} className="text-sm hover:underline">{r.summary || "View review"}</Link>
                  <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground"><SentimentBadge sentiment={r.sentiment} />{formatDate(r.created_at)}</div>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      <div className="grid gap-6">
        <Section title="Category scores per month" description={`Months with fewer than ${MIN_SAMPLE} mentions of a category are left blank.`}>
          {hasTrend ? (
            <ScoreTrendChart data={trend} series={SCORECARD_CATEGORIES.map((c) => ({ key: c, name: CATEGORY_LABEL[c] }))} />
          ) : (
            <p className="text-sm text-muted-foreground">Not enough data yet. Trends appear once a category has at least {MIN_SAMPLE} mentions in a month.</p>
          )}
        </Section>
        <Section title="How scores are calculated">
          <div className="grid gap-2 text-sm text-muted-foreground">
            <p><strong className="text-foreground">Category scores</strong> come from review analysis. Each review is checked for what it says about each category. A positive mention counts fully, a mixed or neutral mention counts as half, and a negative mention counts as zero. The score is that total divided by the number of reviews mentioning the category, times 100.</p>
            <p><strong className="text-foreground">Overall customer satisfaction</strong> comes from star ratings: (average rating − 1) ÷ 4 × 100. So 5★ on average is 100 and 1★ on average is 0.</p>
            <p>A score only appears once at least {MIN_SAMPLE} reviews (or ratings) back it, so one or two reviews can&apos;t swing it. Reviews that don&apos;t mention a category don&apos;t affect that category. Click a category to read the reviews behind it.</p>
          </div>
        </Section>
      </div>
    </>
  );
}
