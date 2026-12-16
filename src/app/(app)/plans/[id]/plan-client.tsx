"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { PlanForm } from "@/components/app/plan-form";
import { useServerAction } from "@/lib/use-server-action";
import { actionSchema } from "@/lib/validation";
import { addPlanAction, deleteAction, toggleAction, updatePlan } from "@/app/actions/improve";
import type { ImprovementAction } from "@/types/db";
import type { PlanInput } from "@/lib/validation";
import type { z } from "zod";
import { cn } from "@/lib/utils";

export function EditPlan({ id, defaults, disabled }: { id: string; defaults: PlanInput; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <Button size="sm" variant="outline" disabled={disabled} onClick={() => setOpen(true)}>
        <Pencil /> Edit details
      </Button>
    );
  return (
    <div className="mt-4 w-full rounded-xl border bg-card p-5">
      <PlanForm defaults={defaults} action={(v) => updatePlan(id, v)} submitLabel="Save plan" onDone={() => setOpen(false)} />
      <Button size="sm" variant="ghost" className="mt-2" onClick={() => setOpen(false)}>Cancel</Button>
    </div>
  );
}

function ActionRow({ a, planId, editable }: { a: ImprovementAction; planId: string; editable: boolean }) {
  const { pending, run } = useServerAction();
  const del = useServerAction();
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <Checkbox
        className="mt-0.5"
        checked={a.is_done}
        disabled={!editable || pending}
        aria-label={a.is_done ? `Mark "${a.title}" not done` : `Mark "${a.title}" done`}
        onCheckedChange={(c) => run(() => toggleAction(a.id, !!c, planId))}
      />
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm", a.is_done && "text-muted-foreground line-through")}>{a.title}</p>
        {a.detail && <p className="text-xs text-muted-foreground">{a.detail}</p>}
        <p className="mt-0.5 text-[11px] text-muted-foreground">{a.source === "ai" ? "From recommendation" : "Custom task"}</p>
      </div>
      {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
      {editable && (
        <Button size="icon-sm" variant="ghost" aria-label="Delete task" disabled={del.pending} onClick={() => del.run(() => deleteAction(a.id, planId))}>
          <Trash2 />
        </Button>
      )}
    </li>
  );
}

export function ActionList({ planId, actions, editable }: { planId: string; actions: ImprovementAction[]; editable: boolean }) {
  const form = useForm<z.input<typeof actionSchema>>({ resolver: zodResolver(actionSchema) as never, defaultValues: { title: "", detail: "" } });
  const { pending, run } = useServerAction();
  return (
    <div>
      {actions.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">No tasks yet. Add the first step below.</p>
      ) : (
        <ul className="divide-y">{actions.map((a) => <ActionRow key={a.id} a={a} planId={planId} editable={editable} />)}</ul>
      )}
      {editable && (
        <form
          noValidate
          className="flex gap-2 border-t p-3"
          onSubmit={form.handleSubmit((v) => run(() => addPlanAction(planId, v)).then((r) => r.ok && form.reset()))}
        >
          <Input aria-label="New task" placeholder="Add a custom task…" aria-invalid={!!form.formState.errors.title} {...form.register("title")} />
          <Button type="submit" size="lg" variant="outline" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Plus />} Add</Button>
        </form>
      )}
      {form.formState.errors.title && <p className="px-3 pb-2 text-xs text-destructive">{form.formState.errors.title.message}</p>}
    </div>
  );
}
