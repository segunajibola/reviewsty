"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/action";
import { fieldErrors, forgotSchema, loginSchema, registerSchema, resetSchema } from "@/lib/validation";
import { requestOrigin } from "@/lib/request";

/** Only allow same-site relative redirects (prevents open redirects). */
function safeNext(next: unknown, fallback = "/dashboard") {
  const v = typeof next === "string" ? next : "";
  return v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : fallback;
}

export async function signIn(input: unknown, next?: string): Promise<ActionState> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return { error: /confirm/i.test(error.message) ? "Please confirm your email first — check your inbox for the link." : "Incorrect email or password." };
  }
  redirect(safeNext(next));
}

export async function signUp(input: unknown, next?: string): Promise<ActionState> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { email, password, full_name } = parsed.data;
  const supabase = await createClient();
  const target = safeNext(next, "/onboarding");
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name },
      emailRedirectTo: `${await requestOrigin()}/auth/confirm?next=${encodeURIComponent(target)}`,
    },
  });
  if (error) {
    if (/registered|exists/i.test(error.message)) return { error: "An account with this email already exists. Try signing in." };
    if (/password/i.test(error.message)) return { fieldErrors: { password: [error.message] } };
    return { error: "We couldn't create your account. Please try again." };
  }
  if (!data.session) return { ok: true, message: `We've sent a confirmation link to ${email}. Open it to finish signing up.` };
  redirect(target);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function requestPasswordReset(input: unknown): Promise<ActionState> {
  const parsed = forgotSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo: `${await requestOrigin()}/auth/confirm?next=/reset-password` });
  // Same response whether or not the account exists (no account enumeration).
  return { ok: true, message: "If an account exists for that email, a reset link is on its way." };
}

export async function updatePassword(input: unknown): Promise<ActionState> {
  const parsed = resetSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Your reset link has expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: /different/i.test(error.message) ? "Choose a password you haven't used before." : "Couldn't update your password." };
  redirect("/dashboard?password=updated");
}
