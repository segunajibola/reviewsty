import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Lightbulb, Megaphone, Plus } from "lucide-react";
import { growthReady, requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isOpenAIConfigured, isServiceRoleConfigured } from "@/lib/server-env";
import { usageSummary } from "@/lib/entitlements";
import { billingMode } from "@/lib/billing/service";
import { buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EmptyState, PageHeader, PriorityBadge, ScopeBadge, Section, Stat, Stars } from "@/components/app/bits";
import { ReviewList, reviewListSelect, type ReviewListItem } from "@/components/app/review-list";
import { VolumeChart } from "@/components/charts/charts";
import { monthsBetween, shareOrNull } from "@/lib/analytics";
import { MIN_SAMPLE } from "@/lib/constants";
import { answerExcerpt, formatDate, formatMonth, pct, timeAgo, truncate } from "@/lib/format";
import type { BusinessInsight, ImprovementRecommendation } from "@/types/db";
import { GettingStarted } from "@/components/app/checklist";

export const metadata: Metadata = { title: "Overview" };

const DAY = 86400000;

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const ws = await requireWorkspace();
  const sp = await searchParams;
  const supabase = await createClient();
  const now = new Date();
  const b = ws.business.id;
  const last30 = { p_business: b, p_from: new Date(now.getTime() - 30 * DAY).toISOString(), p_to: new Date(now.getTime() + DAY).toISOString() };
  const yearFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
  const advanced = ws.can("advanced_analytics");

  const [allTime, recent30, monthly, reviews, insights, recs, plans, campaigns, neg, pos] = await Promise.all([
    supabase.rpc("analytics_overview", { p_business: b, p_from: "2000-01-01T00:00:00Z", p_to: last30.p_to }),
    supabase.rpc("analytics_overview", last30),
    supabase.rpc("analytics_monthly", { p_business: b, p_from: yearFrom.toISOString(), p_to: last30.p_to }),
    supabase.from("reviews").select(reviewListSelect(growthReady(ws))).eq("business_id", b).eq("is_archived", false).order("created_at", { ascending: false }).limit(5),
    supabase.from("business_insights").select("*").eq("business_id", b).in("status", ["open", "acknowledged"]).order("generated_at", { ascending: false }).limit(4),
    supabase.from("improvement_recommendations").select("id, insight_id, problem, actions, priority, difficulty, status").eq("business_id", b).eq("status", "new").order("created_at", { ascending: false }).limit(3),
    supabase.from("improvement_plans").select("status, actions:improvement_actions(is_done)").eq("business_id", b),
    supabase.from("campaigns").select("id, status", { count: "exact" }).eq("business_id", b),
    advanced ? supabase.rpc("analytics_topics", { ...last30, p_from: "2000-01-01T00:00:00Z", p_sentiment: "negative", p_limit: 5 }) : Promise.resolve({ data: [] }),
    advanced ? supabase.rpc("analytics_topics", { ...last30, p_from: "2000-01-01T00:00:00Z", p_sentiment: "positive", p_limit: 5 }) : Promise.resolve({ data: [] }),
  ]);

  type Ov = { total: number; rated: number; avg_rating: number | null; analyzed: number; positive: number; negative: number; pending: number };
  const all = (allTime.data ?? { total: 0, rated: 0, avg_rating: null, analyzed: 0, positive: 0, negative: 0, pending: 0 }) as Ov;
  const r30 = (recent30.data ?? { total: 0 }) as Ov;
  const byMonth = new Map(((monthly.data ?? []) as { month: string; reviews: number }[]).map((m) => [m.month, Number(m.reviews)]));
  const volume = monthsBetween(yearFrom, now).map((m) => ({ label: formatMonth(m), reviews: byMonth.get(m) ?? 0 }));
  const usage = usageSummary(ws);
  const planRows = (plans.data ?? []) as { status: string; actions: { is_done: boolean }[] }[];
  const totalActions = planRows.reduce((n, p) => n + p.actions.length, 0);
  const doneActions = planRows.reduce((n, p) => n + p.actions.filter((a) => a.is_done).length, 0);
  const activeCampaigns = (campaigns.data ?? []).filter((c) => c.status === "active").length;
  const total = Number(all.total);

  // Follow-ups (migration 8): works without push alerts.
  const ready = growthReady(ws);
  const [openRes, resolvedRes] = ready
    ? await Promise.all([
        supabase
          .from("reviews")
          .select("id, customer_name, rating, content, mode, created_at, contact_requested", { count: "exact" })
          .eq("business_id", b)
          .eq("attention_status", "open")
          .eq("is_archived", false)
          .order("created_at", { ascending: false })
          .limit(3),
        supabase.from("reviews").select("id", { count: "exact", head: true }).eq("business_id", b).eq("attention_status", "resolved").gte("resolved_at", new Date(now.getTime() - 30 * DAY).toISOString()),
      ])
    : [{ data: [], count: 0 }, { count: 0 }];
  const openCount = openRes.count ?? 0;
  const openRows = (openRes.data ?? []) as { id: string; customer_name: string | null; rating: number | null; content: string; mode: string | null; created_at: string; contact_requested: boolean }[];
  const resolved30 = resolvedRes.count ?? 0;

  const warnings: string[] = [];
  if (!isServiceRoleConfigured) warnings.push("SUPABASE_SERVICE_ROLE_KEY is not set, so public review pages can't accept submissions yet.");
  if (!isServiceRoleConfigured) warnings.push("SUPABASE_SERVICE_ROLE_KEY is not set on the server, so public review pages can't save feedback.");
  if (!isOpenAIConfigured && ws.can("ai_analysis")) warnings.push("OPENAI_API_KEY is not set. Reviews are analysed with the built-in rule-based fallback, which is less accurate.");
  if (billingMode() === "unconfigured") warnings.push("Payments aren't configured (no PAYSTACK_SECRET_KEY), so upgrades are unavailable.");

  return (
    <>
      <PageHeader
        title={`Welcome${ws.profile?.full_name ? `, ${ws.profile.full_name.split(" ")[0]}` : ""}`}
        description={`Here's what customers are telling ${ws.business.name}.`}
        actions={<Link href="/campaigns/new" className={buttonVariants({ size: "sm" })}><Plus /> New campaign</Link>}
      />

      {sp.password === "updated" && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"><CheckCircle2 className="size-4" /> Your password was updated.</div>
      )}
      {warnings.length > 0 && ws.isManager && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p className="flex items-center gap-2 font-medium"><AlertTriangle className="size-4" /> Setup needed</p>
          <ul className="mt-1 list-disc pl-6">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}
      {ready && <GettingStarted business={ws.business} campaigns={(campaigns.data ?? []).length} reviews={total} isManager={ws.isManager} />}

      {ready && openCount > 0 && (
        <section className="mb-6 rounded-xl border border-amber-300 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 px-4 py-3 dark:border-amber-900">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-medium"><AlertTriangle className="size-4 text-amber-600" /> {openCount} {openCount === 1 ? "customer needs" : "customers need"} attention</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">Low ratings or negative feedback not yet resolved{resolved30 ? ` · ${resolved30} resolved in the last 30 days` : ""}.</p>
            </div>
            <Link href="/reviews?attention=open" className={buttonVariants({ size: "sm", variant: "outline" })}>See all</Link>
          </div>
          <ul className="divide-y divide-amber-200 dark:divide-amber-900">
            {openRows.map((r) => (
              <li key={r.id}>
                <Link href={`/reviews/${r.id}`} className="grid gap-0.5 px-4 py-2.5 text-sm hover:bg-amber-100/50 dark:hover:bg-amber-950/50">
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium">{r.customer_name || "Anonymous"}</span>
                    <Stars rating={r.rating} />
                    {r.contact_requested && <span className="text-xs text-emerald-700 dark:text-emerald-400">Wants a call back</span>}
                    <span className="ml-auto text-xs text-muted-foreground">{timeAgo(r.created_at)}</span>
                  </span>
                  <span className="truncate text-muted-foreground">{truncate(answerExcerpt(r.content, r.mode), 120) || "Rating only"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {usage.reached && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          <span>You&apos;ve used all {usage.limit} reviews for this month. New customers can&apos;t submit until {formatDate(usage.resetsAt)} unless you upgrade.</span>
          <Link href="/billing" className={buttonVariants({ size: "sm" })}>Upgrade</Link>
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Total reviews" value={total} href="/reviews" />
        <Stat label="Last 30 days" value={Number(r30.total)} />
        <Stat label="Average rating" value={Number(all.rated) >= MIN_SAMPLE && all.avg_rating ? `${Number(all.avg_rating).toFixed(1)} ★` : "—"} hint={Number(all.rated) >= MIN_SAMPLE ? `${all.rated} ratings` : `Shown after ${MIN_SAMPLE} ratings`} />
        <Stat label="Positive" value={shareOrNull(Number(all.positive), Number(all.analyzed)) !== null ? `${shareOrNull(Number(all.positive), Number(all.analyzed))}%` : "—"} hint={`${all.analyzed} analysed`} />
        <div className="col-span-2 rounded-xl border bg-card px-4 py-3 lg:col-span-1">
          <p className="text-xs text-muted-foreground">Reviews this month</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight">{usage.used} <span className="text-sm font-normal text-muted-foreground">of {usage.limit}</span></p>
          <Progress value={usage.percent} className="mt-2" aria-label="Monthly review allowance used" />
          <p className="mt-1 text-xs text-muted-foreground">Resets {formatDate(usage.resetsAt)}</p>
        </div>
      </div>

      {total === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No reviews yet"
          description={activeCampaigns ? "Share your campaign link or QR code with customers. Their feedback will appear here." : "Create a campaign, then share its link or QR code with customers."}
          action={<Link href="/campaigns" className={buttonVariants()}>{activeCampaigns ? "Share a campaign" : "Create a campaign"}</Link>}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="grid gap-6 lg:col-span-2">
            <Section title="Reviews per month" description="Last 6 months"><VolumeChart data={volume} /></Section>
            <Section title="Recent reviews" actions={<Link href="/reviews" className="text-sm text-muted-foreground hover:underline">View all</Link>}>
              <ReviewList reviews={(reviews.data ?? []) as unknown as ReviewListItem[]} />
            </Section>
          </div>
          <div className="grid content-start gap-6">
            <Section title="Latest insights" actions={<Link href="/insights" className="text-sm text-muted-foreground hover:underline">All</Link>}>
              {(insights.data ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">{total < 3 ? "Insights appear after at least 3 reviews." : "Generate insights from your reviews on the AI Insights page."}</p>
              ) : (
                <ul className="grid gap-3">
                  {((insights.data ?? []) as BusinessInsight[]).map((i) => (
                    <li key={i.id}>
                      <Link href={`/insights/${i.id}`} className="group grid gap-1">
                        <span className="text-sm font-medium group-hover:underline">{i.title}</span>
                        <span className="flex flex-wrap gap-1.5"><PriorityBadge priority={i.priority} /><ScopeBadge insight={i} /></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
            <Section title="Recommended actions">
              {(recs.data ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Open an insight to get a step-by-step recommendation.</p>
              ) : (
                <ul className="grid gap-3">
                  {((recs.data ?? []) as Pick<ImprovementRecommendation, "id" | "insight_id" | "problem" | "actions" | "priority">[]).map((r) => (
                    <li key={r.id} className="flex gap-2">
                      <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-500" />
                      <Link href={`/insights/${r.insight_id}`} className="text-sm hover:underline">{r.actions[0]?.title ?? r.problem}</Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
            {advanced && (
              <Section title="Top themes" description="All time">
                <div className="grid gap-3 text-sm">
                  <div><p className="mb-1 text-xs font-medium text-muted-foreground">Complaints</p>{((neg.data ?? []) as { topic: string; mentions: number }[]).map((t) => <p key={t.topic} className="flex justify-between"><span>{t.topic}</span><span className="tabular-nums text-muted-foreground">{Number(t.mentions)}</span></p>)}{!(neg.data ?? []).length && <p className="text-muted-foreground">None yet</p>}</div>
                  <div><p className="mb-1 text-xs font-medium text-muted-foreground">Compliments</p>{((pos.data ?? []) as { topic: string; mentions: number }[]).map((t) => <p key={t.topic} className="flex justify-between"><span>{t.topic}</span><span className="tabular-nums text-muted-foreground">{Number(t.mentions)}</span></p>)}{!(pos.data ?? []).length && <p className="text-muted-foreground">None yet</p>}</div>
                </div>
              </Section>
            )}
            <Section title="Improvement progress" actions={<Link href="/plans" className="text-sm text-muted-foreground hover:underline">Plans</Link>}>
              {planRows.length === 0 ? (
                <p className="text-sm text-muted-foreground">No improvement plans yet.</p>
              ) : (
                <div className="grid gap-2 text-sm">
                  <p>{planRows.filter((p) => p.status === "in_progress").length} in progress · {planRows.filter((p) => p.status === "completed").length} completed</p>
                  <Progress value={totalActions ? pct(doneActions, totalActions) : 0} aria-label="Actions completed" />
                  <p className="text-xs text-muted-foreground">{doneActions} of {totalActions} actions done</p>
                </div>
              )}
            </Section>
          </div>
        </div>
      )}
    </>
  );
}
