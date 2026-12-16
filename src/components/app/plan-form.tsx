"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormAlert, SubmitButton, selectClass } from "@/components/form";
import { planSchema, type PlanInput } from "@/lib/validation";
import { useServerAction } from "@/lib/use-server-action";
import { PLAN_STATUS_LABEL } from "@/lib/constants";
import type { ActionState } from "@/lib/action";

export function PlanForm({ defaults, action, submitLabel, onDone }: { defaults?: Partial<PlanInput>; action: (v: PlanInput) => Promise<ActionState>; submitLabel: string; onDone?: () => void }) {
  const form = useForm<PlanInput>({
    resolver: zodResolver(planSchema) as never,
    defaultValues: { title: "", problem: "", description: "", priority: "medium", assignee_name: "", start_date: "", target_date: "", status: "not_started", ...defaults },
  });
  const { pending, run } = useServerAction();
  const e = form.formState.errors;
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={form.handleSubmit((v) =>
        run(() => action(v), { onSuccess: onDone }).then((res) => {
          if (res.fieldErrors) for (const [k, m] of Object.entries(res.fieldErrors)) if (m?.[0]) form.setError(k as keyof PlanInput, { message: m[0] });
          if (res.error) form.setError("root", { message: res.error });
        }),
      )}
    >
      <FormAlert message={e.root?.message} />
      <Field label="Title" htmlFor="title" error={e.title?.message}>
        <Input id="title" aria-invalid={!!e.title} placeholder="e.g. Reply to every enquiry within 2 hours" {...form.register("title")} />
      </Field>
      <Field label="Problem being addressed" htmlFor="problem" error={e.problem?.message} optional>
        <Textarea id="problem" rows={2} {...form.register("problem")} />
      </Field>
      <Field label="Description" htmlFor="description" error={e.description?.message} optional>
        <Textarea id="description" rows={3} {...form.register("description")} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Priority" htmlFor="priority">
          <select id="priority" className={selectClass} {...form.register("priority")}>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </Field>
        <Field label="Status" htmlFor="status">
          <select id="status" className={selectClass} {...form.register("status")}>
            {Object.entries(PLAN_STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Assigned to" htmlFor="assignee_name" error={e.assignee_name?.message} optional>
          <Input id="assignee_name" placeholder="Name" {...form.register("assignee_name")} />
        </Field>
        <Field label="Start date" htmlFor="start_date" error={e.start_date?.message} optional>
          <Input id="start_date" type="date" {...form.register("start_date")} />
        </Field>
        <Field label="Target completion" htmlFor="target_date" error={e.target_date?.message} optional>
          <Input id="target_date" type="date" {...form.register("target_date")} />
        </Field>
      </div>
      <div><SubmitButton pending={pending}>{submitLabel}</SubmitButton></div>
    </form>
  );
}
