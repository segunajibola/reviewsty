"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/auth";
import { checkManager } from "@/lib/entitlements";
import type { ActionState } from "@/lib/action";
import { requestOrigin } from "@/lib/request";
import { isServiceRoleConfigured } from "@/lib/server-env";
import { cancelAtPeriodEnd, getPlans, recordDemoResult, resumeSubscription, scheduleDowngrade, startCheckout } from "@/lib/billing/service";

function notReady(): ActionState | null {
  return isServiceRoleConfigured ? null : { error: "Billing isn't configured on this server (SUPABASE_SERVICE_ROLE_KEY missing)." };
}

export async function checkout(planCode: string, interval: "monthly" | "yearly" = "monthly"): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws) ?? notReady();
  if (denied) return denied;
  if (!/^[a-z0-9_]{2,32}$/.test(planCode)) return { error: "Unknown plan." };
  if (interval !== "monthly" && interval !== "yearly") return { error: "Unknown billing period." };
  const res = await startCheckout({ businessId: ws.business.id, userId: ws.userId, email: ws.email, planCode, origin: await requestOrigin(), interval });
  if ("error" in res) return { error: res.error };
  redirect(res.url);
}

/** Downgrade: to Free = cancel at period end; to a cheaper paid plan = scheduled. */
export async function changePlan(planCode: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws) ?? notReady();
  if (denied) return denied;
  const plans = await getPlans();
  const target = plans.find((p) => p.code === planCode);
  const current = plans.find((p) => p.code === ws.entitlements.plan_code);
  if (!target || !current) return { error: "Unknown plan." };
  if (target.price_kobo >= current.price_kobo) return { error: "Use checkout to upgrade or renew." };
  const res = target.price_kobo === 0 ? await cancelAtPeriodEnd(ws.business.id) : await scheduleDowngrade(ws.business.id, planCode);
  if ("error" in res) return { error: res.error };
  revalidatePath("/billing");
  return {
    ok: true,
    message:
      target.price_kobo === 0
        ? "Your subscription will end at the close of the current period. You'll then move to the Free plan."
        : `You'll move to ${target.name} when the current period ends. You'll be asked to pay for ${target.name} then.`,
  };
}

export async function cancelSubscription(): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws) ?? notReady();
  if (denied) return denied;
  const res = await cancelAtPeriodEnd(ws.business.id);
  if ("error" in res) return { error: res.error };
  revalidatePath("/billing");
  return { ok: true, message: "Cancelled. You keep paid features until the end of the current period." };
}

export async function resume(): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws) ?? notReady();
  if (denied) return denied;
  const res = await resumeSubscription(ws.business.id);
  if ("error" in res) return { error: res.error };
  revalidatePath("/billing");
  return { ok: true, message: res.note ?? "Your subscription will continue." };
}

export async function completeDemoPayment(reference: string, result: "success" | "failed"): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws) ?? notReady();
  if (denied) return denied;
  if (result !== "success" && result !== "failed") return { error: "Invalid result." };
  const res = await recordDemoResult(reference, ws.business.id, result);
  if ("error" in res) return { error: res.error };
  // Same path as a real provider: the callback page verifies server-side.
  redirect(`/billing/callback?reference=${encodeURIComponent(reference)}`);
}
