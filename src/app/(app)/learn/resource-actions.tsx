"use client";

import { Bookmark, BookmarkCheck, CheckCircle2, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { selectClass } from "@/components/form";
import { useServerAction } from "@/lib/use-server-action";
import { linkResourceToPlan, saveResource, setResourceStatus, unsaveResource } from "@/app/actions/improve";

export function ResourceActions({
  resourceId, saved, status, planId, plans, defaultPlanId,
}: {
  resourceId: string;
  saved: boolean;
  status: "saved" | "completed" | null;
  planId: string | null;
  plans: { id: string; title: string }[];
  defaultPlanId?: string | null;
}) {
  const { pending, run } = useServerAction();
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {saved ? (
        <Button size="xs" variant="ghost" disabled={pending} onClick={() => run(() => unsaveResource(resourceId))}><BookmarkCheck /> Saved</Button>
      ) : (
        <Button size="xs" variant="outline" disabled={pending} onClick={() => run(() => saveResource(resourceId, defaultPlanId ?? null))}>
          <Bookmark /> {defaultPlanId ? "Save to plan" : "Save"}
        </Button>
      )}
      <Button size="xs" variant="ghost" disabled={pending} onClick={() => run(() => setResourceStatus(resourceId, status === "completed" ? "saved" : "completed"))}>
        {status === "completed" ? <><CheckCircle2 className="text-emerald-600" /> Completed</> : <><Circle /> Mark completed</>}
      </Button>
      {saved && plans.length > 0 && (
        <select
          aria-label="Link to improvement plan"
          className={selectClass + " h-6 w-auto max-w-44 text-xs"}
          value={planId ?? ""}
          disabled={pending}
          onChange={(e) => run(() => linkResourceToPlan(resourceId, e.target.value || null))}
        >
          <option value="">Not linked to a plan</option>
          {plans.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
      )}
    </div>
  );
}
