"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, SubmitButton, selectClass } from "@/components/form";
import { BUSINESS_TYPES, INDUSTRIES } from "@/lib/constants";
import { businessSchema, type BusinessInput } from "@/lib/validation";
import { useServerAction } from "@/lib/use-server-action";
import type { ActionState } from "@/lib/action";

export function BusinessForm({
  defaults,
  action,
  submitLabel,
  disabled,
}: {
  defaults?: Partial<BusinessInput>;
  action: (v: BusinessInput) => Promise<ActionState>;
  submitLabel: string;
  disabled?: boolean;
}) {
  const form = useForm<BusinessInput>({
    resolver: zodResolver(businessSchema) as never,
    defaultValues: { name: "", business_type: "business", industry: "", description: "", website: "", location: "", contact_email: "", contact_phone: "", ...defaults },
  });
  const { pending, run } = useServerAction();
  const e = form.formState.errors;
  const onSubmit = (v: BusinessInput) =>
    run(() => action(v)).then((res) => {
      if (res.fieldErrors) for (const [k, msg] of Object.entries(res.fieldErrors)) if (msg?.[0]) form.setError(k as keyof BusinessInput, { message: msg[0] });
    });

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4" noValidate>
      <fieldset disabled={disabled} className="grid gap-4">
        <Field label="Business or professional name" htmlFor="name" error={e.name?.message} hint="Freelancers can use their own name.">
          <Input id="name" aria-invalid={!!e.name} {...form.register("name")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="What describes you best?" htmlFor="business_type" error={e.business_type?.message}>
            <select id="business_type" className={selectClass} {...form.register("business_type")}>
              {BUSINESS_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </Field>
          <Field label="Industry" htmlFor="industry" error={e.industry?.message}>
            <select id="industry" className={selectClass} aria-invalid={!!e.industry} {...form.register("industry")}>
              <option value="">Choose…</option>
              {INDUSTRIES.map((i) => <option key={i} value={i}>{i}</option>)}
            </select>
          </Field>
        </div>
        <Field label="What does your business do?" htmlFor="description" error={e.description?.message} hint="One or two sentences. This helps the AI give relevant advice." optional>
          <Textarea id="description" rows={3} {...form.register("description")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Website" htmlFor="website" error={e.website?.message} optional>
            <Input id="website" placeholder="example.com" {...form.register("website")} />
          </Field>
          <Field label="Location" htmlFor="location" error={e.location?.message} optional>
            <Input id="location" placeholder="City, area" {...form.register("location")} />
          </Field>
          <Field label="Contact email" htmlFor="contact_email" error={e.contact_email?.message} optional>
            <Input id="contact_email" type="email" {...form.register("contact_email")} />
          </Field>
          <Field label="Contact phone" htmlFor="contact_phone" error={e.contact_phone?.message} optional>
            <Input id="contact_phone" type="tel" {...form.register("contact_phone")} />
          </Field>
        </div>
      </fieldset>
      <div>
        <SubmitButton pending={pending} disabled={disabled}>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
