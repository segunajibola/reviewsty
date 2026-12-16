"use client";

import { useFieldArray, useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, SubmitButton, selectClass } from "@/components/form";
import { CAMPAIGN_PURPOSES, DEFAULT_QUESTIONS, QUESTION_KINDS, RATING_PROMPT } from "@/lib/constants";
import { campaignSchema, type CampaignInput } from "@/lib/validation";
import { useServerAction } from "@/lib/use-server-action";
import type { ActionState } from "@/lib/action";

export function CampaignForm({
  defaults,
  action,
  submitLabel,
  locations,
  conversationAvailable,
}: {
  defaults?: Partial<CampaignInput>;
  action: (v: CampaignInput) => Promise<ActionState>;
  submitLabel: string;
  locations: { id: string; name: string }[];
  conversationAvailable: boolean;
}) {
  const form = useForm<CampaignInput>({
    resolver: zodResolver(campaignSchema) as never,
    defaultValues: {
      name: "",
      purpose: "general",
      description: "",
      thank_you_message: "",
      ask_rating: true,
      allow_conversation: true,
      status: "active",
      location_id: "",
      questions: DEFAULT_QUESTIONS,
      ...defaults,
    },
  });
  const questions = useFieldArray({ control: form.control, name: "questions" });
  const { pending, run } = useServerAction();
  const e = form.formState.errors;
  const lastError = (form.formState.errors.root?.message as string | undefined) ?? undefined;

  const onSubmit = (v: CampaignInput) =>
    run(() => action(v)).then((res) => {
      if (res.fieldErrors) for (const [k, msg] of Object.entries(res.fieldErrors)) if (msg?.[0]) form.setError(k as keyof CampaignInput, { message: msg[0] });
      if (res.error) form.setError("root", { message: res.error });
    });

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-6" noValidate>
      <FormAlert message={lastError} />
      <section className="grid gap-4 rounded-xl border bg-card p-5">
        <h2 className="text-sm font-medium">Campaign details</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Campaign name" htmlFor="name" error={e.name?.message} hint="Customers see this as the title of the feedback page.">
            <Input id="name" aria-invalid={!!e.name} placeholder="e.g. December orders" {...form.register("name")} />
          </Field>
          <Field label="Purpose" htmlFor="purpose" error={e.purpose?.message}>
            <select id="purpose" className={selectClass} {...form.register("purpose")}>
              {CAMPAIGN_PURPOSES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Short description (shown to customers)" htmlFor="description" error={e.description?.message} optional>
          <Textarea id="description" rows={2} placeholder="Tell us how we did — it takes less than a minute." {...form.register("description")} />
        </Field>
        <Field label="Thank-you message" htmlFor="thank_you_message" error={e.thank_you_message?.message} optional hint="Shown after a customer submits.">
          <Input id="thank_you_message" placeholder="Thank you! Your feedback helps us improve." {...form.register("thank_you_message")} />
        </Field>
        {locations.length > 0 && (
          <Field label="Location" htmlFor="location_id" optional>
            <select id="location_id" className={selectClass} {...form.register("location_id")}>
              <option value="">All locations</option>
              {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </Field>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <Toggle control={form.control} name="ask_rating" label="Ask for a star rating" hint={`“${RATING_PROMPT}”`} />
          <Toggle
            control={form.control}
            name="allow_conversation"
            label="AI conversation"
            hint={conversationAvailable ? "Customers can answer by chatting." : "Available on Pro. The standard form is used."}
          />
          <Controller
            control={form.control}
            name="status"
            render={({ field }) => (
              <label className="flex items-start justify-between gap-3 rounded-lg border p-3 text-sm">
                <span>
                  <span className="font-medium">Accepting feedback</span>
                  <span className="block text-xs text-muted-foreground">{field.value === "active" ? "Active" : "Paused"}</span>
                </span>
                <Switch checked={field.value === "active"} onCheckedChange={(c) => field.onChange(c ? "active" : "paused")} />
              </label>
            )}
          />
        </div>
      </section>

      <section className="grid gap-4 rounded-xl border bg-card p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-medium">Questions</h2>
            <p className="text-xs text-muted-foreground">Keep it short. Optional questions get more honest answers.</p>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={() => questions.replace(DEFAULT_QUESTIONS)}>
            <RotateCcw /> Use defaults
          </Button>
        </div>
        {e.questions?.message && <FormAlert message={e.questions.message} />}
        <ol className="grid gap-3">
          {questions.fields.map((f, i) => (
            <li key={f.id} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_auto]">
              <div className="grid gap-2">
                <Input aria-label={`Question ${i + 1}`} aria-invalid={!!e.questions?.[i]?.prompt} {...form.register(`questions.${i}.prompt`)} />
                {e.questions?.[i]?.prompt && <p className="text-xs text-destructive">{e.questions[i]?.prompt?.message}</p>}
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <select aria-label="Answer type" className={selectClass + " h-8 w-auto"} {...form.register(`questions.${i}.kind`)}>
                    {QUESTION_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                  </select>
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" className="size-4 accent-[var(--primary)]" {...form.register(`questions.${i}.required`)} /> Required
                  </label>
                </div>
              </div>
              <div className="flex gap-1 sm:flex-col">
                <Button type="button" size="icon-sm" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => questions.move(i, i - 1)}><ArrowUp /></Button>
                <Button type="button" size="icon-sm" variant="ghost" aria-label="Move down" disabled={i === questions.fields.length - 1} onClick={() => questions.move(i, i + 1)}><ArrowDown /></Button>
                <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove question" onClick={() => questions.remove(i)}><Trash2 /></Button>
              </div>
            </li>
          ))}
        </ol>
        <div>
          <Button type="button" variant="outline" size="sm" disabled={questions.fields.length >= 10} onClick={() => questions.append({ prompt: "", kind: "long_text", required: false })}>
            <Plus /> Add question
          </Button>
        </div>
      </section>

      <div className="flex gap-2">
        <SubmitButton pending={pending}>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}

function Toggle({ control, name, label, hint }: { control: ReturnType<typeof useForm<CampaignInput>>["control"]; name: "ask_rating" | "allow_conversation"; label: string; hint: string }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <label className="flex items-start justify-between gap-3 rounded-lg border p-3 text-sm">
          <span>
            <span className="font-medium">{label}</span>
            <span className="block text-xs text-muted-foreground">{hint}</span>
          </span>
          <Switch checked={!!field.value} onCheckedChange={field.onChange} />
        </label>
      )}
    />
  );
}
