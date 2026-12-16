import type { Metadata } from "next";
import Link from "next/link";
import { ListChecks, Plus } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, PageHeader, PlanStatusBadge, PriorityBadge, Stat, UpgradeCard } from "@/components/app/bits";
import { formatDate } from "@/lib/format";
import { PLAN_STATUS_LABEL } from "@/lib/constants";
import type { ImprovementPlan } from "@/types/db";

export const metadata: Metadata = { title: "Improvement Plans" };

export default async function PlansPage({ searchParams }: PageProps<"/plans">) {
  const ws = await requireWorkspace();
  const sp = await searchParams;
  const status = typeof sp.status === "string" && sp.status in PLAN_STATUS_LABEL ? sp.status : null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("improvement_plans")
    .select("*, actions:improvement_actions(is_done)")
    .eq("business_id", ws.business.id)
    .order("created_at", { ascending: false });
  const all = (data ?? []) as (ImprovementPlan & { actions: { is_done: boolean }[] })[];
  const plans = status ? all.filter((p) => p.status === status) : all;
  const totalActions = all.reduce((n, p) => n + p.actions.length, 0);
  const doneActions = all.reduce((n, p) => n + p.actions.filter((a) => a.is_done).length, 0);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <PageHeader
        title="Improvement Plans"
        description="Turn insights into actions, track progress, and review what you've completed."
        actions={ws.can("improvement_plans") ? <Link href="/plans/new" className={buttonVariants()}><Plus /> New plan</Link> : undefined}
      />
      {!ws.can("improvement_plans") && <div className="mb-6"><UpgradeCard feature="improvement_plans" /></div>}
      {all.length > 0 && (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Active plans" value={all.filter((p) => p.status === "in_progress" || p.status === "not_started").length} />
          <Stat label="Completed plans" value={all.filter((p) => p.status === "completed").length} />
          <Stat label="Actions completed" value={`${doneActions} / ${totalActions}`} />
          <Stat label="Overdue" value={all.filter((p) => p.target_date && p.target_date < today && (p.status === "in_progress" || p.status === "not_started")).length} />
        </div>
      )}
      <div className="mb-4 flex flex-wrap gap-1.5 text-sm">
        {[["", "All"], ...Object.entries(PLAN_STATUS_LABEL)].map(([v, l]) => (
          <Link key={v} href={v ? `/plans?status=${v}` : "/plans"} className={`rounded-full border px-3 py-1 ${status === v || (!status && !v) ? "border-primary bg-accent font-medium" : "text-muted-foreground hover:bg-muted"}`}>{l}</Link>
        ))}
      </div>
      {plans.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title={all.length ? "No plans with this status" : "No improvement plans yet"}
          description="Open an AI insight, generate a recommendation, and turn it into a plan with ready-made actions."
          action={<Link href="/insights" className={buttonVariants({ variant: "outline" })}>Go to insights</Link>}
        />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {plans.map((p) => {
            const done = p.actions.filter((a) => a.is_done).length;
            const pctDone = p.actions.length ? Math.round((done / p.actions.length) * 100) : 0;
            const overdue = p.target_date && p.target_date < today && (p.status === "in_progress" || p.status === "not_started");
            return (
              <li key={p.id}>
                <Link href={`/plans/${p.id}`} className="grid gap-2 px-4 py-3 hover:bg-muted/50 sm:grid-cols-[1fr_200px] sm:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{p.title}</span>
                      <PlanStatusBadge status={p.status} />
                      <PriorityBadge priority={p.priority} />
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {p.assignee_name ? `${p.assignee_name} · ` : ""}
                      {p.target_date ? <span className={overdue ? "text-destructive" : ""}>Target {formatDate(p.target_date)}{overdue ? " (overdue)" : ""}</span> : "No target date"}
                    </p>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-muted-foreground"><span>{done}/{p.actions.length} actions</span><span>{pctDone}%</span></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${pctDone}%` }} /></div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
