import type { Metadata } from "next";
import Link from "next/link";
import { Lightbulb, RefreshCw } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isOpenAIConfigured } from "@/lib/server-env";
import { Badge } from "@/components/ui/badge";
import { CategoryBadge, EmptyState, PageHeader, PriorityBadge, ScopeBadge, UpgradeCard } from "@/components/app/bits";
import { ActionButton } from "@/components/app/action-button";
import { generateInsights } from "@/app/actions/reviews";
import { MIN_REVIEWS_FOR_INSIGHTS } from "@/lib/insights/constants";
import { formatDate, timeAgo } from "@/lib/format";
import type { BusinessInsight } from "@/types/db";

export const metadata: Metadata = { title: "AI Insights" };

const GROUPS = [
  { kind: "problem", title: "Problems to fix" },
  { kind: "opportunity", title: "Opportunities" },
  { kind: "strength", title: "What customers value" },
] as const;
const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

export default async function InsightsPage({ searchParams }: PageProps<"/insights">) {
  const ws = await requireWorkspace();
  const sp = await searchParams;
  const showClosed = sp.show === "all";
  const header = (
    <PageHeader
      title="AI Insights"
      description="Patterns across your reviews, each backed by the actual feedback behind it. AI insights can be refreshed once a week."
      actions={
        ws.can("insights") ? (
          <ActionButton action={generateInsights}>
            <RefreshCw /> Refresh insights
          </ActionButton>
        ) : undefined
      }
    />
  );
  if (!ws.can("insights")) {
    return <>{header}<UpgradeCard feature="insights" /></>;
  }
  const supabase = await createClient();
  let query = supabase.from("business_insights").select("*").eq("business_id", ws.business.id);
  if (!showClosed) query = query.in("status", ["open", "acknowledged"]);
  const [{ data }, { count: analysed }] = await Promise.all([
    query.order("generated_at", { ascending: false }),
    supabase.from("reviews").select("id", { count: "exact", head: true }).eq("business_id", ws.business.id).eq("analysis_status", "done"),
  ]);
  const insights = ((data ?? []) as BusinessInsight[]).sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || b.evidence_count - a.evidence_count);
  const lastRun = insights.reduce<string | null>((m, i) => (!m || i.generated_at > m ? i.generated_at : m), null);

  return (
    <>
      {header}
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span>{analysed ?? 0} analysed reviews</span>
        {lastRun && <span>Last refreshed {timeAgo(lastRun)}</span>}
        {!isOpenAIConfigured && <span className="text-amber-700">AI not configured — insights use keyword rules.</span>}
        <Link href={showClosed ? "/insights" : "/insights?show=all"} className="ml-auto text-primary">{showClosed ? "Hide resolved & dismissed" : "Show resolved & dismissed"}</Link>
      </div>
      {insights.length === 0 ? (
        <EmptyState
          icon={Lightbulb}
          title={(analysed ?? 0) < MIN_REVIEWS_FOR_INSIGHTS ? "Not enough feedback yet" : "No insights yet"}
          description={
            (analysed ?? 0) < MIN_REVIEWS_FOR_INSIGHTS
              ? `Insights need at least ${MIN_REVIEWS_FOR_INSIGHTS} analysed reviews so patterns aren't guessed from too little data.`
              : "Click “Refresh insights” to analyse your recent reviews for patterns."
          }
        />
      ) : (
        <div className="grid gap-6">
          {GROUPS.map((g) => {
            const items = insights.filter((i) => i.kind === g.kind);
            if (!items.length) return null;
            return (
              <section key={g.kind}>
                <h2 className="mb-2 text-sm font-medium text-muted-foreground">{g.title}</h2>
                <ul className="divide-y rounded-xl border bg-card">
                  {items.map((i) => (
                    <li key={i.id}>
                      <Link href={`/insights/${i.id}`} className="block px-4 py-3 hover:bg-muted/50">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{i.title}</span>
                          {i.status !== "open" && <Badge variant="outline" className="capitalize">{i.status}</Badge>}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{i.explanation}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {i.kind !== "strength" && <PriorityBadge priority={i.priority} />}
                          <ScopeBadge insight={i} />
                          <CategoryBadge category={i.category} />
                          <span className="ml-auto text-xs text-muted-foreground">{formatDate(i.generated_at)}</span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
