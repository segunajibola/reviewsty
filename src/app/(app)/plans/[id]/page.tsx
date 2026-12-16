import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen, CheckCircle2, Lightbulb, Play, Trash2 } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, PlanStatusBadge, PriorityBadge, Section, UpgradeCard } from "@/components/app/bits";
import { ActionButton } from "@/components/app/action-button";
import { deletePlan, setPlanStatus } from "@/app/actions/improve";
import { formatDate } from "@/lib/format";
import type { ImprovementAction, ImprovementPlan } from "@/types/db";
import { ActionList, EditPlan } from "./plan-client";

export const metadata: Metadata = { title: "Improvement plan" };

export default async function PlanPage({ params, searchParams }: PageProps<"/plans/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const ws = await requireWorkspace();
  const supabase = await createClient();
  const { data } = await supabase.from("improvement_plans").select("*, insight:business_insights(id, title)").eq("id", id).eq("business_id", ws.business.id).maybeSingle();
  if (!data) notFound();
  const plan = data as ImprovementPlan & { insight: { id: string; title: string } | null };
  const [{ data: actions }, { data: resources }] = await Promise.all([
    supabase.from("improvement_actions").select("*").eq("plan_id", id).order("position").order("created_at"),
    supabase.from("saved_resources").select("status, resource:learning_resources(id, title, section, resource_type)").eq("plan_id", id),
  ]);
  const list = (actions ?? []) as ImprovementAction[];
  const done = list.filter((a) => a.is_done).length;
  const pct = list.length ? Math.round((done / list.length) * 100) : 0;
  const editable = ws.can("improvement_plans");
  const linked = ((resources ?? []) as unknown as { status: string; resource: { id: string; title: string; resource_type: string } | null }[]).filter((r) => r.resource);

  return (
    <>
      <Link href="/plans" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Plans</Link>
      {sp.created && <p className="mb-4 rounded-lg border border-primary/20 bg-accent/50 px-3 py-2 text-sm">Plan created. Tick off actions as you complete them.</p>}
      <PageHeader
        title={plan.title}
        actions={
          <>
            {plan.status === "not_started" && <ActionButton size="sm" variant="outline" disabled={!editable} action={setPlanStatus.bind(null, id, "in_progress")}><Play /> Start</ActionButton>}
            {plan.status !== "completed" && plan.status !== "cancelled" && (
              <ActionButton size="sm" disabled={!editable} action={setPlanStatus.bind(null, id, "completed")}><CheckCircle2 /> Mark completed</ActionButton>
            )}
            {(plan.status === "completed" || plan.status === "cancelled") && <ActionButton size="sm" variant="outline" disabled={!editable} action={setPlanStatus.bind(null, id, "in_progress")}>Reopen</ActionButton>}
            <EditPlan
              id={id}
              disabled={!editable}
              defaults={{
                title: plan.title, problem: plan.problem, description: plan.description, priority: plan.priority, assignee_name: plan.assignee_name ?? "",
                start_date: plan.start_date ?? "", target_date: plan.target_date ?? "", status: plan.status,
              }}
            />
            <ActionButton size="sm" variant="ghost" action={deletePlan.bind(null, id)} confirm={{ title: "Delete this plan?", description: "Its tasks will be deleted too. The insight stays.", confirmLabel: "Delete plan", destructive: true }}>
              <Trash2 />
            </ActionButton>
          </>
        }
      >
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <PlanStatusBadge status={plan.status} />
          <PriorityBadge priority={plan.priority} />
          {plan.assignee_name && <span>Assigned to {plan.assignee_name}</span>}
          <span>{plan.start_date ? `Started ${formatDate(plan.start_date)}` : "No start date"} · {plan.target_date ? `Target ${formatDate(plan.target_date)}` : "No target"}</span>
          {plan.completed_at && <span>Completed {formatDate(plan.completed_at)}</span>}
        </div>
      </PageHeader>
      {!editable && <div className="mb-6"><UpgradeCard feature="improvement_plans" compact /></div>}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Section title="Actions" description={`${done} of ${list.length} done · ${pct}%`}>
          <div className="-m-4">
            <div className="h-1 bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} /></div>
            <ActionList planId={id} actions={list} editable={editable} />
          </div>
        </Section>
        <div className="grid content-start gap-6">
          {(plan.problem || plan.description) && (
            <Section title="About this plan">
              {plan.problem && <><p className="text-xs font-medium text-muted-foreground">Problem</p><p className="mb-3 text-sm">{plan.problem}</p></>}
              {plan.description && <><p className="text-xs font-medium text-muted-foreground">Why it matters</p><p className="text-sm whitespace-pre-line">{plan.description}</p></>}
            </Section>
          )}
          {plan.insight && (
            <Section title="Related insight">
              <Link href={`/insights/${plan.insight.id}`} className="inline-flex items-center gap-1.5 text-sm hover:underline"><Lightbulb className="size-4 text-muted-foreground" /> {plan.insight.title}</Link>
            </Section>
          )}
          <Section title="Learning resources" actions={<Link href={`/learn?plan=${id}`} className="text-xs text-primary">Add</Link>}>
            {linked.length === 0 ? (
              <p className="text-sm text-muted-foreground">Link guides, books or courses from Learn &amp; Improve to this plan.</p>
            ) : (
              <ul className="grid gap-1.5 text-sm">
                {linked.map((r) => (
                  <li key={r.resource!.id} className="flex items-center gap-1.5">
                    <BookOpen className="size-3.5 text-muted-foreground" />
                    <Link href={`/learn/${r.resource!.id}`} className={r.status === "completed" ? "text-muted-foreground line-through" : "hover:underline"}>{r.resource!.title}</Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
