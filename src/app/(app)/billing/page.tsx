import type { Metadata } from "next";
import { Check, Info } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { usageSummary } from "@/lib/entitlements";
import { billingMode } from "@/lib/billing/service";
import { annualPriceKobo } from "@/lib/billing/periods";
import Link from "next/link";
import { FEATURES, formatNaira, type FeatureKey } from "@/lib/plans";
import { formatDate, formatDateTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, Section } from "@/components/app/bits";
import { ActionButton } from "@/components/app/action-button";
import { cancelSubscription, changePlan, checkout, resume } from "@/app/actions/billing";
import { cn } from "@/lib/utils";
import type { PaymentTransaction, SubscriptionPlan } from "@/types/db";

export const metadata: Metadata = { title: "Billing & Subscription" };

const STATUS_LABEL: Record<string, string> = { active: "Active", past_due: "Payment overdue", cancelled: "Cancelled", expired: "Expired" };
const TX_STYLE: Record<string, string> = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  failed: "border-red-200 bg-red-50 text-red-800",
  abandoned: "bg-muted text-muted-foreground",
  refunded: "bg-muted text-muted-foreground",
};

export default async function BillingPage({ searchParams }: PageProps<"/billing">) {
  const ws = await requireWorkspace();
  const sp = await searchParams;
  const supabase = await createClient();
  const [plansRes, txRes] = await Promise.all([
    supabase.from("subscription_plans").select("*").eq("is_active", true).order("sort_order"),
    supabase.from("payment_transactions").select("*").eq("business_id", ws.business.id).order("created_at", { ascending: false }).limit(20),
  ]);
  const plans = (plansRes.data ?? []) as SubscriptionPlan[];
  const txs = (txRes.data ?? []) as PaymentTransaction[];
  const ent = ws.entitlements;
  const sub = ent.subscription;
  const usage = usageSummary(ws);
  const current = plans.find((p) => p.code === ent.plan_code);
  const scheduled = plans.find((p) => p.id === sub?.scheduled_plan_id);
  const mode = billingMode();
  const paid = current && current.price_kobo > 0;
  // A paid plan with no end date was granted by the platform owner (complimentary / lifetime).
  const lifetime = Boolean(paid && sub && sub.status === "active" && !sub.current_period_end);
  const canPay = ws.isManager && mode !== "unconfigured";
  // Yearly = 10 x monthly (two months free). Only offered once annual prices exist (migration 8).
  // Yearly is shown first: one payment fee a year instead of twelve, and paid up front.
  const annualAvailable = plans.some((p) => p.price_kobo > 0 && p.annual_price_kobo);
  const interval: "monthly" | "yearly" = annualAvailable && sp.interval !== "monthly" ? "yearly" : "monthly";
  const priceFor = (p: SubscriptionPlan) => (interval === "yearly" ? annualPriceKobo(p) : p.price_kobo);
  const per = interval === "yearly" ? "year" : "month";

  return (
    <>
      <PageHeader title="Billing & Subscription" description="Plans are billed in Naira, monthly or yearly. Payments are verified on our server before any plan changes." />

      {mode === "demo" && (
        <div className="mb-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <Info className="mt-0.5 size-4 shrink-0" /> Demo billing mode: checkout is simulated and no money is charged. Set PAYSTACK_SECRET_KEY to take real payments.
        </div>
      )}
      {mode === "unconfigured" && (
        <div className="mb-4 flex gap-2 rounded-lg border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" /> Payments aren&apos;t configured on this server yet, so upgrades are unavailable.
        </div>
      )}
      {!ws.isManager && <p className="mb-4 text-sm text-muted-foreground">Only the business owner or an admin can change the plan.</p>}

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Section title="Current plan">
          <div className="grid gap-2 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              <span className="text-xl font-semibold">{ent.plan_name}</span>
              {sub && paid && <Badge variant="outline">{STATUS_LABEL[sub.status] ?? sub.status}</Badge>}
              {sub?.provider === "demo" && <Badge variant="outline">Demo</Badge>}
            </p>
            {lifetime && <p className="text-muted-foreground">Complimentary plan with no end date. Nothing to pay.</p>}
            {paid && sub?.billing_interval === "yearly" && <p className="text-muted-foreground">Billed yearly.</p>}
            {paid && sub?.current_period_end && (
              <p className="text-muted-foreground">
                {sub.cancel_at_period_end ? "Ends" : sub.recurring ? "Renews" : "Paid through"} {formatDate(sub.current_period_end)}
                {!sub.recurring && !sub.cancel_at_period_end && " — renew manually before then to keep your plan."}
              </p>
            )}
            {scheduled && <p className="text-muted-foreground">Switching to {scheduled.name} when this period ends.</p>}
            {sub?.status === "past_due" && <p className="text-red-700">Your last renewal payment failed. Paid features stay on until {formatDate(sub.current_period_end)}.</p>}
            {ws.isManager && paid && sub && !lifetime && (
              <div className="mt-1 flex flex-wrap gap-2">
                {sub.cancel_at_period_end || scheduled ? (
                  <ActionButton size="sm" variant="outline" action={resume}>Keep {ent.plan_name}</ActionButton>
                ) : (
                  <ActionButton size="sm" variant="outline" action={cancelSubscription} confirm={{ title: `Cancel ${ent.plan_name}?`, description: `You keep paid features until ${formatDate(sub.current_period_end)}, then move to the Free plan. Your reviews are kept.`, confirmLabel: "Cancel plan", destructive: true }}>Cancel plan</ActionButton>
                )}
              </div>
            )}
          </div>
        </Section>
        <Section title="Usage this month">
          <div className="grid gap-2 text-sm">
            <p><span className="text-xl font-semibold">{usage.used}</span> of {usage.limit} reviews used this month</p>
            <Progress value={usage.percent} aria-label="Reviews used" />
            <p className="text-muted-foreground">{usage.remaining} remaining · resets {formatDate(usage.resetsAt)} (Lagos time)</p>
            <p className="text-muted-foreground">Active campaigns: {ent.active_campaigns}{ent.campaign_limit !== null ? ` of ${ent.campaign_limit}` : " (unlimited)"}</p>
            <p className="text-xs text-muted-foreground">Only submitted reviews count. Link visits and QR scans never do.</p>
          </div>
        </Section>
      </div>

      {annualAvailable && (
        <div className="mb-4 flex items-center gap-3">
          <div className="inline-grid grid-cols-2 rounded-lg bg-muted p-1 text-sm" role="group" aria-label="Billing period">
            {(["yearly", "monthly"] as const).map((i) => (
              <Link
                key={i}
                href={i === "yearly" ? "/billing" : "/billing?interval=monthly"}
                scroll={false}
                aria-current={interval === i ? "true" : undefined}
                className={cn("rounded-md px-3 py-1.5 text-center", interval === i ? "bg-background font-medium shadow-xs" : "text-muted-foreground")}
              >
                {i === "monthly" ? "Monthly" : "Yearly"}
              </Link>
            ))}
          </div>
          <p className="text-sm text-muted-foreground"><span className="font-medium text-primary">Pay yearly and get 2 months free.</span> One payment, no monthly renewals to worry about.</p>
        </div>
      )}
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {plans.map((p) => {
          const isCurrent = p.code === ent.plan_code;
          const isUpgrade = current ? p.price_kobo > current.price_kobo : p.price_kobo > 0;
          const isScheduled = scheduled?.id === p.id;
          return (
            <div key={p.id} className={cn("flex flex-col rounded-xl border bg-card p-5", isCurrent && "border-primary ring-1 ring-primary")}>
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">{p.name}</h3>
                {isCurrent && <Badge>Current</Badge>}
                {isScheduled && <Badge variant="outline">Scheduled</Badge>}
              </div>
              <p className="mt-2 text-2xl font-semibold">{p.price_kobo ? formatNaira(priceFor(p)) : "₦0"}<span className="text-sm font-normal text-muted-foreground"> / {per}</span></p>
              {interval === "yearly" && p.price_kobo > 0 && (
                <p className="text-xs text-muted-foreground">Same as {formatNaira(Math.round(priceFor(p) / 12))} a month · you save {formatNaira(p.price_kobo * 12 - priceFor(p))}</p>
              )}
              {annualAvailable && interval === "monthly" && p.price_kobo > 0 && (
                <Link href="/billing" scroll={false} className="text-xs font-medium text-primary hover:underline">
                  Save {formatNaira(p.price_kobo * 12 - annualPriceKobo(p))} by paying yearly
                </Link>
              )}
              {p.description && <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>}
              <ul className="mt-4 grid flex-1 content-start gap-1.5 text-sm">
                <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{p.review_limit.toLocaleString()} reviews / month</li>
                <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{p.campaign_limit === null ? "Unlimited campaigns" : `${p.campaign_limit} active campaign${p.campaign_limit === 1 ? "" : "s"}`}</li>
                {p.location_limit > 1 && <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" />Up to {p.location_limit} locations</li>}
                {p.member_limit > 1 && <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" />Up to {p.member_limit} team members</li>}
                {p.features.filter((f) => f in FEATURES).map((f) => (
                  <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{FEATURES[f as FeatureKey]}</li>
                ))}
              </ul>
              <div className="mt-5">
                {isCurrent ? (
                  p.price_kobo > 0 && canPay && !sub?.recurring && !lifetime ? (
                    <ActionButton className="w-full" variant="outline" action={checkout.bind(null, p.code, interval)}>{interval === "yearly" ? "Renew for a year" : "Renew for another month"}</ActionButton>
                  ) : (
                    <p className="text-center text-sm text-muted-foreground">Your current plan</p>
                  )
                ) : isUpgrade ? (
                  <ActionButton className="w-full" disabled={!canPay} action={checkout.bind(null, p.code, interval)}>Upgrade to {p.name}{interval === "yearly" ? " (yearly)" : ""}</ActionButton>
                ) : isScheduled ? (
                  <p className="text-center text-sm text-muted-foreground">Starts {formatDate(sub?.current_period_end ?? null)}</p>
                ) : (
                  <ActionButton
                    className="w-full"
                    variant="outline"
                    disabled={!ws.isManager || !paid || lifetime}
                    action={changePlan.bind(null, p.code)}
                    confirm={{ title: `Switch to ${p.name}?`, description: `The change happens when your current period ends (${formatDate(sub?.current_period_end ?? null)}). Until then you keep ${ent.plan_name}.`, confirmLabel: "Schedule change" }}
                  >
                    Downgrade to {p.name}
                  </ActionButton>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mb-6 text-xs text-muted-foreground">Upgrades start immediately with a fresh period of one month (or 12 months when paying yearly). There is no proration. Downgrades and cancellations take effect at the end of the paid period.</p>

      <Section title="Payment history">
        {txs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No payments yet.</p>
        ) : (
          <div className="-m-4 overflow-x-auto">
            <Table>
              <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Plan</TableHead><TableHead>Amount</TableHead><TableHead>Status</TableHead><TableHead>Reference</TableHead></TableRow></TableHeader>
              <TableBody>
                {txs.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell>{formatDateTime(t.paid_at ?? t.created_at)}</TableCell>
                    <TableCell>{plans.find((p) => p.id === t.plan_id)?.name ?? "—"}{t.purpose === "renewal" && " (renewal)"}</TableCell>
                    <TableCell className="tabular-nums">{formatNaira(t.amount_kobo)}</TableCell>
                    <TableCell><Badge variant="outline" className={TX_STYLE[t.status]}>{t.status}</Badge>{t.provider === "demo" && <span className="ml-1 text-xs text-muted-foreground">demo</span>}</TableCell>
                    <TableCell className="font-mono text-xs">{t.reference}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Section>
    </>
  );
}
