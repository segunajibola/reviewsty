/** Pure billing-period maths (unit tested). */

/** Same day n months later, clamped to the month's last day (Jan 31 + 1 -> Feb 28/29; Feb 29 + 12 -> Feb 28). */
export function addMonths(d: Date, months: number) {
  const out = new Date(d.getTime());
  const day = out.getUTCDate();
  out.setUTCDate(1);
  out.setUTCMonth(out.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(day, lastDay));
  return out;
}

export function addOneMonth(d: Date) {
  return addMonths(d, 1);
}

export type BillingInterval = "monthly" | "yearly";

export const intervalMonths = (i: BillingInterval | null | undefined) => (i === "yearly" ? 12 : 1);

/** Yearly price: the configured annual price, else 10 x monthly (two months free). */
export function annualPriceKobo(plan: { price_kobo: number; annual_price_kobo?: number | null }) {
  return plan.annual_price_kobo && plan.annual_price_kobo > 0 ? plan.annual_price_kobo : plan.price_kobo * 10;
}

/**
 * Period granted by a successful payment.
 *  - Renewing the SAME plan while it is still running extends from its end.
 *  - Anything else (new plan, upgrade, lapsed plan) starts now.
 *    Upgrades are not prorated in this release (documented).
 */
export function periodForPayment(opts: {
  now: Date;
  currentPlanId: string | null;
  currentPeriodEnd: Date | null;
  paidPlanId: string;
  /** 1 for monthly (default), 12 for yearly. */
  months?: number;
}) {
  const running = opts.currentPeriodEnd && opts.currentPeriodEnd > opts.now;
  const start = running && opts.currentPlanId === opts.paidPlanId ? opts.currentPeriodEnd! : opts.now;
  return { start, end: addMonths(start, opts.months ?? 1) };
}

export type PlanChange = "upgrade" | "downgrade" | "same" | "renew";

export function classifyChange(currentPriceKobo: number, targetPriceKobo: number, samePlan: boolean, isRunning: boolean): PlanChange {
  if (samePlan) return isRunning ? "same" : "renew";
  return targetPriceKobo > currentPriceKobo ? "upgrade" : "downgrade";
}
