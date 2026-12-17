import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Gauge } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, PageHeader, Section, Stat, UpgradeCard } from "@/components/app/bits";
import { RatingTrendChart, SentimentStackChart, VolumeChart } from "@/components/charts/charts";
import { RangeFilter } from "@/components/charts/range-filter";
import { monthsBetween, parseRange, shareOrNull } from "@/lib/analytics";
import { MIN_SAMPLE } from "@/lib/constants";
import { formatDate, formatMonth, pct } from "@/lib/format";

export const metadata: Metadata = { title: "Analytics" };

type Overview = { total: number; rated: number; avg_rating: number | null; analyzed: number; positive: number; neutral: number; negative: number; mixed: number; pending: number };
type Monthly = { month: string; reviews: number; rated: number; avg_rating: number | null; positive: number; negative: number; neutral: number; mixed: number };
type Topic = { topic: string; mentions: number };
type CampaignRow = { campaign_id: string; name: string; status: string; created_at: string; visits: number; submissions: number; avg_rating: number | null };

function TopicBars({ items, color, empty }: { items: Topic[]; color: string; empty: string }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  const max = Math.max(...items.map((i) => Number(i.mentions)));
  return (
    <ul className="grid gap-2">
      {items.map((t) => (
        <li key={t.topic}>
          <Link href={`/reviews?q=${encodeURIComponent(t.topic)}`} className="group grid gap-1">
            <div className="flex justify-between text-sm"><span className="group-hover:underline">{t.topic}</span><span className="tabular-nums text-muted-foreground">{Number(t.mentions)}</span></div>
            <div className="h-1.5 rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${(Number(t.mentions) / max) * 100}%`, background: color }} /></div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  const ws = await requireWorkspace();
  const sp = await searchParams;
  const range = parseRange({ range: sp.range as string, from: sp.from as string, to: sp.to as string });
  const p = { p_business: ws.business.id, p_from: range.from.toISOString(), p_to: range.to.toISOString() };
  const advanced = ws.can("advanced_analytics");
  const supabase = await createClient();
  const daily = range.key === "30d";
  const [ov, monthly, days, neg, pos, camps, plans] = await Promise.all([
    supabase.rpc("analytics_overview", p),
    supabase.rpc("analytics_monthly", p),
    daily ? supabase.rpc("analytics_daily", p) : Promise.resolve({ data: [] }),
    advanced ? supabase.rpc("analytics_topics", { ...p, p_sentiment: "negative", p_limit: 8 }) : Promise.resolve({ data: [] }),
    advanced ? supabase.rpc("analytics_topics", { ...p, p_sentiment: "positive", p_limit: 8 }) : Promise.resolve({ data: [] }),
    advanced ? supabase.rpc("analytics_campaigns", p) : Promise.resolve({ data: [] }),
    supabase.from("improvement_plans").select("status, actions:improvement_actions(is_done)").eq("business_id", ws.business.id),
  ]);
  const o = (ov.data ?? { total: 0, rated: 0, avg_rating: null, analyzed: 0, positive: 0, neutral: 0, negative: 0, mixed: 0, pending: 0 }) as Overview;
  const byMonth = new Map(((monthly.data ?? []) as Monthly[]).map((m) => [m.month, m]));
  const firstMonth = range.key === "all" && byMonth.size ? new Date([...byMonth.keys()].sort()[0]) : range.from;
  const months = monthsBetween(firstMonth, range.to);
  const monthRows = months.map((m) => byMonth.get(m) ?? { month: m, reviews: 0, rated: 0, avg_rating: null, positive: 0, negative: 0, neutral: 0, mixed: 0 });

  const volume = daily
    ? ((days.data ?? []) as { day: string; reviews: number }[]).map((d) => ({ label: formatDate(d.day, { day: "numeric", month: "short" }), reviews: Number(d.reviews) }))
    : monthRows.map((m) => ({ label: formatMonth(m.month), reviews: Number(m.reviews) }));
  const planRows = (plans.data ?? []) as { status: string; actions: { is_done: boolean }[] }[];
  const actionsTotal = planRows.reduce((n, r) => n + r.actions.length, 0);
  const actionsDone = planRows.reduce((n, r) => n + r.actions.filter((a) => a.is_done).length, 0);
  const positiveShare = shareOrNull(Number(o.positive), Number(o.analyzed));
  const negativeShare = shareOrNull(Number(o.negative), Number(o.analyzed));

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Every number comes from real submissions. Percentages and averages appear once there's enough data."
        actions={
          <>
            <Link href="/analytics/staff" className={buttonVariants({ variant: "outline", size: "sm" })}>Staff</Link>
            <Link href="/reports" className={buttonVariants({ variant: "outline", size: "sm" })}>Monthly report</Link>
            <Link href="/analytics/scorecard" className={buttonVariants({ variant: "outline", size: "sm" })}><Gauge /> Scorecard</Link>
          </>
        }
      />
      <Suspense><RangeFilter current={range.key} /></Suspense>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Reviews" value={Number(o.total)} hint={range.label} />
        <Stat label="Average rating" value={Number(o.rated) >= MIN_SAMPLE && o.avg_rating ? `${Number(o.avg_rating).toFixed(1)} ★` : "—"} hint={Number(o.rated) >= MIN_SAMPLE ? `${o.rated} ratings` : `Needs ${MIN_SAMPLE} ratings (${o.rated} so far)`} />
        <Stat label="Positive" value={positiveShare !== null ? `${positiveShare}%` : "—"} hint={`${o.positive} of ${o.analyzed} analysed`} />
        <Stat label="Negative" value={negativeShare !== null ? `${negativeShare}%` : "—"} hint={`${o.negative} of ${o.analyzed} analysed`} />
        <Stat label="Mixed / neutral" value={`${Number(o.mixed) + Number(o.neutral)}`} hint={o.pending ? `${o.pending} awaiting analysis` : "reviews"} />
      </div>

      {Number(o.total) === 0 ? (
        <EmptyState title="No reviews in this period" description="Share a campaign link to start collecting feedback, or choose a longer date range." />
      ) : (
        <div className="grid gap-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <Section title={daily ? "Reviews per day" : "Reviews per month"}><VolumeChart data={volume} /></Section>
            <Section title="Sentiment per month" description="Analysed reviews only">
              <SentimentStackChart data={monthRows.map((m) => ({ label: formatMonth(m.month), positive: Number(m.positive), mixed: Number(m.mixed), neutral: Number(m.neutral), negative: Number(m.negative) }))} />
            </Section>
          </div>
          <Section title="Average rating per month">
            <RatingTrendChart minSample={MIN_SAMPLE} data={monthRows.map((m) => ({ label: formatMonth(m.month), avg: Number(m.rated) >= MIN_SAMPLE && m.avg_rating !== null ? Number(m.avg_rating) : null, rated: Number(m.rated) }))} />
          </Section>

          {advanced ? (
            <>
              <div className="grid gap-6 lg:grid-cols-2">
                <Section title="Most common complaints" description="Topics mentioned negatively — click to see the reviews">
                  <TopicBars items={(neg.data ?? []) as Topic[]} color="#ec4647" empty="No complaints identified in this period." />
                </Section>
                <Section title="Most common compliments" description="Topics mentioned positively">
                  <TopicBars items={(pos.data ?? []) as Topic[]} color="#257de0" empty="No compliments identified in this period." />
                </Section>
              </div>
              <Section title="Campaign performance">
                <div className="-m-4 overflow-x-auto">
                  <Table>
                    <TableHeader><TableRow><TableHead>Campaign</TableHead><TableHead className="text-right">Submissions</TableHead><TableHead className="text-right">Unique visits</TableHead><TableHead className="text-right">Conversion</TableHead><TableHead className="text-right">Avg rating</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {((camps.data ?? []) as CampaignRow[]).map((c) => (
                        <TableRow key={c.campaign_id}>
                          <TableCell><Link href={`/campaigns/${c.campaign_id}`} className="hover:underline">{c.name}</Link></TableCell>
                          <TableCell className="text-right tabular-nums">{Number(c.submissions)}</TableCell>
                          <TableCell className="text-right tabular-nums">{Number(c.visits)}</TableCell>
                          <TableCell className="text-right tabular-nums">{Number(c.visits) >= 10 ? `${pct(Number(c.submissions), Number(c.visits))}%` : "—"}</TableCell>
                          <TableCell className="text-right tabular-nums">{Number(c.submissions) >= MIN_SAMPLE && c.avg_rating ? Number(c.avg_rating).toFixed(1) : "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </Section>
            </>
          ) : (
            <UpgradeCard feature="advanced_analytics" />
          )}

          <Section title="Improvement progress">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Plans in progress" value={planRows.filter((r) => r.status === "in_progress").length} />
              <Stat label="Plans completed" value={planRows.filter((r) => r.status === "completed").length} />
              <Stat label="Actions done" value={`${actionsDone} / ${actionsTotal}`} />
              <Stat label="Completion" value={actionsTotal ? `${pct(actionsDone, actionsTotal)}%` : "—"} />
            </div>
          </Section>
        </div>
      )}
    </>
  );
}
