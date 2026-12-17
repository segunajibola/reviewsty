"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Input } from "@/components/ui/input";
import { Field, FormAlert, SubmitButton } from "@/components/form";
import { forgotSchema, loginSchema, registerSchema, resetSchema } from "@/lib/validation";
import { requestPasswordReset, signIn, signUp, updatePassword } from "@/app/actions/auth";
import type { ActionState } from "@/lib/action";

function useAuthSubmit<T>(fn: (v: T) => Promise<ActionState>, setError: (name: never, e: { message: string }) => void) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionState | null>(null);
  const submit = (values: T) =>
    start(async () => {
      const res = await fn(values);
      if (res?.fieldErrors) for (const [k, v] of Object.entries(res.fieldErrors)) if (v?.[0]) setError(k as never, { message: v[0] });
      setResult(res ?? null);
    });
  return { pending, result, submit };
}

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const form = useForm<z.input<typeof loginSchema>>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const { pending, result, submit } = useAuthSubmit((v: z.input<typeof loginSchema>) => signIn(v, next), form.setError as never);
  const e = form.formState.errors;
  return (
    <form onSubmit={form.handleSubmit(submit)} className="grid gap-4" noValidate>
      <div>
        <h1 className="text-lg font-semibold">Sign in</h1>
        <p className="text-sm text-muted-foreground">Welcome back.</p>
      </div>
      {notice && <FormAlert tone="success" message={notice} />}
      <FormAlert message={result?.error} />
      <Field label="Email" htmlFor="email" error={e.email?.message}>
        <Input id="email" type="email" autoComplete="email" aria-invalid={!!e.email} {...form.register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" error={e.password?.message}>
        <Input id="password" type="password" autoComplete="current-password" aria-invalid={!!e.password} {...form.register("password")} />
      </Field>
      <SubmitButton pending={pending} pendingText="Signing in…" className="w-full">Sign in</SubmitButton>
      <div className="flex justify-between text-sm">
        <Link href="/forgot-password" className="text-muted-foreground hover:text-foreground">Forgot password?</Link>
        <Link href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"} className="font-medium text-primary">Create account</Link>
      </div>
    </form>
  );
}

export function RegisterForm({ next }: { next?: string }) {
  const form = useForm<z.input<typeof registerSchema>>({ resolver: zodResolver(registerSchema), defaultValues: { full_name: "", email: "", password: "" } });
  const { pending, result, submit } = useAuthSubmit((v: z.input<typeof registerSchema>) => signUp(v, next), form.setError as never);
  const e = form.formState.errors;
  if (result?.ok) return <FormAlert tone="success" message={result.message} />;
  return (
    <form onSubmit={form.handleSubmit(submit)} className="grid gap-4" noValidate>
      <div>
        <h1 className="text-lg font-semibold">Create your account</h1>
        <p className="text-sm text-muted-foreground">Free plan — no card required.</p>
      </div>
      <FormAlert message={result?.error} />
      <Field label="Your name" htmlFor="full_name" error={e.full_name?.message}>
        <Input id="full_name" autoComplete="name" aria-invalid={!!e.full_name} {...form.register("full_name")} />
      </Field>
      <Field label="Email" htmlFor="email" error={e.email?.message}>
        <Input id="email" type="email" autoComplete="email" aria-invalid={!!e.email} {...form.register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" hint="At least 8 characters." error={e.password?.message}>
        <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!e.password} {...form.register("password")} />
      </Field>
      <SubmitButton pending={pending} pendingText="Creating account…" className="w-full">Create account</SubmitButton>
      <p className="text-center text-xs text-muted-foreground">
        By creating an account you agree to our{" "}
        <Link href="/terms" target="_blank" className="underline underline-offset-2 hover:text-foreground">Terms of Service</Link> and{" "}
        <Link href="/privacy" target="_blank" className="underline underline-offset-2 hover:text-foreground">Privacy Policy</Link>.
      </p>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account? <Link href="/login" className="font-medium text-primary">Sign in</Link>
      </p>
    </form>
  );
}

export function ForgotForm() {
  const form = useForm<z.input<typeof forgotSchema>>({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" } });
  const { pending, result, submit } = useAuthSubmit(requestPasswordReset, form.setError as never);
  return (
    <form onSubmit={form.handleSubmit(submit)} className="grid gap-4" noValidate>
      <div>
        <h1 className="text-lg font-semibold">Reset your password</h1>
        <p className="text-sm text-muted-foreground">We&apos;ll email you a link to set a new password.</p>
      </div>
      {result?.ok ? <FormAlert tone="success" message={result.message} /> : <FormAlert message={result?.error} />}
      <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" {...form.register("email")} />
      </Field>
      <SubmitButton pending={pending} pendingText="Sending…" className="w-full">Send reset link</SubmitButton>
      <Link href="/login" className="text-center text-sm text-muted-foreground hover:text-foreground">Back to sign in</Link>
    </form>
  );
}

export function ResetForm() {
  const form = useForm<z.input<typeof resetSchema>>({ resolver: zodResolver(resetSchema), defaultValues: { password: "", confirm: "" } });
  const { pending, result, submit } = useAuthSubmit(updatePassword, form.setError as never);
  const e = form.formState.errors;
  return (
    <form onSubmit={form.handleSubmit(submit)} className="grid gap-4" noValidate>
      <h1 className="text-lg font-semibold">Choose a new password</h1>
      <FormAlert message={result?.error} />
      <Field label="New password" htmlFor="password" error={e.password?.message}>
        <Input id="password" type="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Field label="Confirm password" htmlFor="confirm" error={e.confirm?.message}>
        <Input id="confirm" type="password" autoComplete="new-password" {...form.register("confirm")} />
      </Field>
      <SubmitButton pending={pending} className="w-full">Update password</SubmitButton>
    </form>
  );
}
