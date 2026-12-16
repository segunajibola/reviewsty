import type { Metadata } from "next";
import { requireWorkspace } from "@/lib/auth";
import { PageHeader, UpgradeCard } from "@/components/app/bits";
import { PlanForm } from "@/components/app/plan-form";
import { createPlan } from "@/app/actions/improve";

export const metadata: Metadata = { title: "New improvement plan" };

export default async function NewPlanPage() {
  const ws = await requireWorkspace();
  return (
    <div className="max-w-3xl">
      <PageHeader title="New improvement plan" description="Tip: the fastest way is to open an insight and turn its recommendation into a plan." />
      {ws.can("improvement_plans") ? (
        <div className="rounded-xl border bg-card p-5"><PlanForm action={createPlan} submitLabel="Create plan" /></div>
      ) : (
        <UpgradeCard feature="improvement_plans" />
      )}
    </div>
  );
}
