/**
 * Subscription & payment service. All writes use the service role, after the
 * caller has been authorised (owner/admin of the business) or the webhook
 * signature has been verified.
 *
 * Paid access is granted ONLY by activateFromVerifiedPayment(), which always
 * re-verifies the transaction with the provider's API, checks amount and
 * currency, and is idempotent (callback + webhook can both arrive).
 */
import "server-only";
import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv, isPaystackConfigured } from "@/lib/server-env";
import { paystackProvider } from "./providers/paystack";
import { demoProvider } from "./providers/demo";
import type { PaymentProvider } from "./providers/types";
import { annualPriceKobo, intervalMonths, periodForPayment, type BillingInterval } from "./periods";
import type { PaymentTransaction, Subscription, SubscriptionPlan } from "@/types/db";

export function getProvider(id?: string): PaymentProvider | null {
  if (id === "demo") return serverEnv.billingDemoMode ? demoProvider : null;
  if (id === "paystack") return isPaystackConfigured ? paystackProvider : null;
  if (isPaystackConfigured) return paystackProvider;
  if (serverEnv.billingDemoMode) return demoProvider;
  return null;
}

export function billingMode(): "paystack" | "demo" | "unconfigured" {
  if (isPaystackConfigured) return "paystack";
  if (serverEnv.billingDemoMode) return "demo";
  return "unconfigured";
}

export async function getPlans() {
  const { data } = await createAdminClient().from("subscription_plans").select("*").eq("is_active", true).order("sort_order");
  return (data ?? []) as SubscriptionPlan[];
}

async function getSubscription(businessId: string) {
  const { data } = await createAdminClient().from("subscriptions").select("*").eq("business_id", businessId).maybeSingle();
  return data as Subscription | null;
}

// ----------------------------------------------------------------- checkout
export async function startCheckout(opts: { businessId: string; userId: string; email: string; planCode: string; origin: string; interval?: BillingInterval }) {
  const provider = getProvider();
  if (!provider) return { error: "Payments are not configured yet. Add PAYSTACK_SECRET_KEY (or enable BILLING_DEMO_MODE for testing)." } as const;
  const admin = createAdminClient();
  const { data: plan } = await admin.from("subscription_plans").select("*").eq("code", opts.planCode).eq("is_active", true).maybeSingle();
  const p = plan as SubscriptionPlan | null;
  if (!p || p.price_kobo <= 0) return { error: "Choose a paid plan." } as const;
  const yearly = opts.interval === "yearly";
  // Yearly needs the annual price column (migration 8); never charge a guessed price without it.
  if (yearly && !p.annual_price_kobo) return { error: "Yearly billing isn't available yet." } as const;
  const amount = yearly ? annualPriceKobo(p) : p.price_kobo;
  // Without an annual Paystack plan, a yearly payment is a one-off charge for 12 months.
  const providerPlanCode = provider.id !== "paystack" ? null : yearly ? (p.paystack_annual_plan_code ?? null) : p.paystack_plan_code;

  const sub = await getSubscription(opts.businessId);
  const reference = `il_${Date.now().toString(36)}_${randomBytes(6).toString("hex")}`;
  const isRenewal = sub?.plan_id === p.id;
  const { error } = await admin.from("payment_transactions").insert({
    business_id: opts.businessId,
    plan_id: p.id,
    provider: provider.id,
    reference,
    amount_kobo: amount,
    currency: p.currency,
    status: "pending",
    purpose: isRenewal ? "renewal" : "subscription",
    initiated_by: opts.userId,
    ...(yearly ? { billing_interval: "yearly" } : {}),
  } as never);
  if (error) return { error: "Could not start checkout. Please try again." } as const;

  try {
    const { authorizationUrl } = await provider.initialize({
      reference,
      email: opts.email,
      amountKobo: amount,
      currency: p.currency,
      callbackUrl: `${opts.origin}/billing/callback?reference=${encodeURIComponent(reference)}`,
      providerPlanCode,
      metadata: { business_id: opts.businessId, plan_code: p.code, reference, interval: yearly ? "yearly" : "monthly" },
    });
    return { url: authorizationUrl, reference } as const;
  } catch (e) {
    console.error("[billing] initialize failed", e instanceof Error ? e.message : e);
    await admin.from("payment_transactions").update({ status: "failed", provider_response: { error: "initialize_failed" } } as never).eq("reference", reference);
    return { error: "The payment provider could not start checkout. Please try again." } as const;
  }
}

// ----------------------------------------------------------------- verification
export type ActivationResult =
  | { status: "activated"; planName: string; periodEnd: string }
  | { status: "already_processed"; planName: string }
  | { status: "pending" }
  | { status: "failed"; reason: string };

export async function activateFromVerifiedPayment(reference: string, opts: { customerCode?: string | null } = {}): Promise<ActivationResult> {
  const admin = createAdminClient();
  const { data: txRow } = await admin.from("payment_transactions").select("*").eq("reference", reference).maybeSingle();
  const tx = txRow as PaymentTransaction | null;
  if (!tx) return { status: "failed", reason: "Unknown payment reference." };

  const { data: planRow } = await admin.from("subscription_plans").select("*").eq("id", tx.plan_id!).maybeSingle();
  const plan = planRow as SubscriptionPlan | null;
  if (!plan) return { status: "failed", reason: "Plan no longer exists." };
  if (tx.status === "success") return { status: "already_processed", planName: plan.name };

  const provider = getProvider(tx.provider);
  if (!provider) return { status: "failed", reason: "Payment provider is not configured." };

  let verified;
  try {
    verified = await provider.verify(reference);
  } catch (e) {
    console.error("[billing] verify failed", e instanceof Error ? e.message : e);
    return { status: "pending" };
  }

  if (verified.status === "pending") return { status: "pending" };
  if (verified.status !== "success") {
    await admin
      .from("payment_transactions")
      .update({ status: verified.status, provider_response: verified.raw, verified_at: new Date().toISOString() } as never)
      .eq("id", tx.id)
      .eq("status", "pending");
    return { status: "failed", reason: verified.status === "abandoned" ? "The payment was not completed." : "The payment failed." };
  }
  if (verified.amountKobo < tx.amount_kobo || verified.currency !== tx.currency) {
    await admin
      .from("payment_transactions")
      .update({ status: "failed", provider_response: { mismatch: true, verified: verified.raw } } as never)
      .eq("id", tx.id);
    return { status: "failed", reason: "The amount paid does not match the plan price." };
  }

  // Claim the transaction atomically: only one caller (callback or webhook) wins.
  const { data: claimed } = await admin
    .from("payment_transactions")
    .update({
      status: "success",
      paid_at: verified.paidAt ?? new Date().toISOString(),
      verified_at: new Date().toISOString(),
      provider_response: verified.raw,
    } as never)
    .eq("id", tx.id)
    .neq("status", "success")
    .select("id");
  if (!claimed?.length) return { status: "already_processed", planName: plan.name };

  const sub = await getSubscription(tx.business_id);
  const now = new Date();
  const { start, end } = periodForPayment({
    now,
    currentPlanId: sub?.plan_id ?? null,
    currentPeriodEnd: sub?.current_period_end ? new Date(sub.current_period_end) : null,
    paidPlanId: plan.id,
    months: intervalMonths(tx.billing_interval),
  });
  const update = {
    plan_id: plan.id,
    status: "active",
    provider: tx.provider,
    current_period_start: start.toISOString(),
    current_period_end: end.toISOString(),
    cancel_at_period_end: false,
    scheduled_plan_id: null,
    ...(opts.customerCode || verified.customerCode ? { provider_customer_code: opts.customerCode ?? verified.customerCode } : {}),
    // Only present once migration 8 is applied (column default is monthly).
    ...(tx.billing_interval ? { billing_interval: tx.billing_interval } : {}),
  };
  if (sub) await admin.from("subscriptions").update(update as never).eq("id", sub.id);
  else await admin.from("subscriptions").insert({ business_id: tx.business_id, ...update } as never);

  // Referral programme: a referral only qualifies after a real (non-demo), verified payment.
  // The reward itself is applied by a platform admin after review (see /admin/referrals).
  if (tx.provider !== "demo") {
    const { error: refErr } = await admin.rpc("qualify_referral" as never, { p_referred: tx.business_id, p_reference: reference } as never);
    if (refErr && !/does not exist|schema cache/i.test(refErr.message)) console.error("[billing] referral check failed", refErr.message);
  }
  return { status: "activated", planName: plan.name, periodEnd: end.toISOString() };
}

/** Demo checkout result (demo mode only, caller verified ownership). */
export async function recordDemoResult(reference: string, businessId: string, result: "success" | "failed") {
  if (!serverEnv.billingDemoMode) return { error: "Demo billing is disabled." } as const;
  const admin = createAdminClient();
  const { data } = await admin
    .from("payment_transactions")
    .update({ provider_response: { demo_result: result } } as never)
    .eq("reference", reference)
    .eq("business_id", businessId)
    .eq("provider", "demo")
    .eq("status", "pending")
    .select("id");
  if (!data?.length) return { error: "This demo payment was not found or is already complete." } as const;
  return { ok: true } as const;
}

// ----------------------------------------------------------------- plan changes
export async function cancelAtPeriodEnd(businessId: string) {
  const admin = createAdminClient();
  const sub = await getSubscription(businessId);
  if (!sub || !sub.current_period_end) return { error: "You're on the free plan." } as const;
  if (sub.provider_subscription_code && sub.provider) {
    try {
      await getProvider(sub.provider)?.cancelRecurring(sub.provider_subscription_code, sub.provider_email_token);
    } catch (e) {
      console.error("[billing] cancelRecurring failed", e instanceof Error ? e.message : e);
      return { error: "Could not cancel automatic renewal with the payment provider. Please try again." } as const;
    }
  }
  await admin
    .from("subscriptions")
    .update({ status: "cancelled", cancel_at_period_end: true, scheduled_plan_id: null } as never)
    .eq("id", sub.id);
  return { ok: true, endsAt: sub.current_period_end } as const;
}

export async function resumeSubscription(businessId: string) {
  const admin = createAdminClient();
  const sub = await getSubscription(businessId);
  if (!sub?.current_period_end || new Date(sub.current_period_end) <= new Date()) return { error: "There is no running paid period to resume." } as const;
  await admin.from("subscriptions").update({ status: "active", cancel_at_period_end: false, scheduled_plan_id: null } as never).eq("id", sub.id);
  return {
    ok: true,
    note: sub.provider_subscription_code ? "Automatic renewal was cancelled with the provider; renew manually before the period ends." : undefined,
  } as const;
}

/** Downgrade to a cheaper paid plan at the end of the current period. */
export async function scheduleDowngrade(businessId: string, planCode: string) {
  const admin = createAdminClient();
  const sub = await getSubscription(businessId);
  const { data: plan } = await admin.from("subscription_plans").select("id, price_kobo").eq("code", planCode).maybeSingle();
  if (!sub?.current_period_end || !plan) return { error: "Nothing to downgrade." } as const;
  if (sub.provider_subscription_code && sub.provider) {
    try {
      await getProvider(sub.provider)?.cancelRecurring(sub.provider_subscription_code, sub.provider_email_token);
    } catch {
      return { error: "Could not update automatic renewal with the payment provider. Please try again." } as const;
    }
  }
  await admin
    .from("subscriptions")
    .update({ scheduled_plan_id: (plan as { id: string }).id, cancel_at_period_end: true } as never)
    .eq("id", sub.id);
  return { ok: true, effectiveAt: sub.current_period_end } as const;
}

// ----------------------------------------------------------------- webhooks
export interface PaystackEvent {
  event: string;
  data: {
    id?: number | string;
    reference?: string;
    status?: string;
    amount?: number;
    currency?: string;
    customer?: { customer_code?: string; email?: string };
    plan?: { plan_code?: string } | string | null;
    subscription_code?: string;
    email_token?: string;
    next_payment_date?: string;
    metadata?: { business_id?: string; reference?: string } | string | null;
  };
}

export async function handlePaystackEvent(evt: PaystackEvent) {
  const admin = createAdminClient();
  const key = `${evt.event}:${evt.data.reference ?? evt.data.subscription_code ?? evt.data.id ?? ""}`;
  // Idempotency: record the event first; a duplicate delivery is a no-op.
  const { error: dupErr } = await admin
    .from("payment_events")
    .insert({ provider: "paystack", event_key: key, event_type: evt.event, payload: evt } as never);
  if (dupErr) {
    if (dupErr.code === "23505") return { handled: false, reason: "duplicate" };
    throw new Error("Could not record webhook event");
  }

  const customerCode = evt.data.customer?.customer_code ?? null;
  const planCode = typeof evt.data.plan === "object" && evt.data.plan ? evt.data.plan.plan_code : typeof evt.data.plan === "string" ? evt.data.plan : undefined;

  switch (evt.event) {
    case "charge.success": {
      const reference = evt.data.reference;
      if (!reference) return { handled: false };
      const { data: existing } = await admin.from("payment_transactions").select("id").eq("reference", reference).maybeSingle();
      if (!existing) {
        // A provider-initiated renewal charge: find the business by customer code.
        if (!customerCode || !planCode) return { handled: false, reason: "unknown reference" };
        const [{ data: subRow }, { data: monthlyPlan }] = await Promise.all([
          admin.from("subscriptions").select("business_id").eq("provider_customer_code", customerCode).maybeSingle(),
          admin.from("subscription_plans").select("id, price_kobo, currency").eq("paystack_plan_code", planCode).maybeSingle(),
        ]);
        let planRow = monthlyPlan as { id: string; price_kobo: number; annual_price_kobo?: number | null; currency: string } | null;
        let yearly = false;
        if (!planRow) {
          // Yearly recurring plan (migration 8 column; an error just means not found).
          const { data: annual } = await admin
            .from("subscription_plans")
            .select("id, price_kobo, annual_price_kobo, currency")
            .eq("paystack_annual_plan_code", planCode)
            .maybeSingle();
          planRow = annual as typeof planRow;
          yearly = !!planRow;
        }
        if (!subRow || !planRow) return { handled: false, reason: "no matching subscription" };
        await admin.from("payment_transactions").insert({
          business_id: (subRow as { business_id: string }).business_id,
          plan_id: planRow.id,
          provider: "paystack",
          reference,
          amount_kobo: yearly ? annualPriceKobo(planRow) : planRow.price_kobo,
          currency: planRow.currency,
          status: "pending",
          purpose: "renewal",
          ...(yearly ? { billing_interval: "yearly" } : {}),
        } as never);
      }
      const result = await activateFromVerifiedPayment(reference, { customerCode });
      return { handled: true, result };
    }
    case "subscription.create": {
      if (!customerCode) return { handled: false };
      await admin
        .from("subscriptions")
        .update({
          provider_subscription_code: evt.data.subscription_code ?? null,
          provider_email_token: evt.data.email_token ?? null,
        } as never)
        .eq("provider_customer_code", customerCode);
      return { handled: true };
    }
    case "subscription.not_renew":
    case "subscription.disable": {
      if (!evt.data.subscription_code) return { handled: false };
      await admin
        .from("subscriptions")
        .update({ cancel_at_period_end: true, status: "cancelled" } as never)
        .eq("provider_subscription_code", evt.data.subscription_code);
      return { handled: true };
    }
    case "invoice.payment_failed": {
      if (!evt.data.subscription_code && !customerCode) return { handled: false };
      const q = admin.from("subscriptions").update({ status: "past_due" } as never);
      if (evt.data.subscription_code) await q.eq("provider_subscription_code", evt.data.subscription_code);
      else await q.eq("provider_customer_code", customerCode!);
      return { handled: true };
    }
    default:
      return { handled: false, reason: "ignored event" };
  }
}
