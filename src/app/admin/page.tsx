import Link from "next/link";
import { requirePlatformAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatNaira } from "@/lib/plans";
import { formatDate } from "@/lib/format";
import { MigrationNotice, PageHeader, Section, Stat } from "@/components/app/bits";

export const dynamic = "force-dynamic";

type Metrics = {
  users: number; businesses: number; active_businesses_30d: number; reviews_total: number; reviews_this_month: number;
  plans: Record<string, number>; paid_subscriptions: number; complimentary_plans: number; revenue_kobo: number; revenue_this_month_kobo: number;
  demo_payments: number; near_limit: number; referrals: Record<string, number>;
};
type BizRow = { id: string; name: string; owner_email: string; created_at: string; plan_code: string; reviews_this_month: number; review_limit: number; last_review_at: string | null };

export default async function AdminOverview() {
  await requirePlatformAdmin();
  const admin = createAdminClient();
  const [{ data, error }, { data: recent }] = await Promise.all([
    admin.rpc("platform_metrics" as never),
    admin.rpc("platform_businesses" as never, { p_limit: 8 } as never),
  ]);
  if (error || !data) return <><PageHeader title="Platform overview" /><MigrationNotice /></>;
  const m = data as Metrics;
  const rows = (recent ?? []) as BizRow[];

  return (
    <>
      <PageHeader title="Platform overview" description="Live figures from the database. Revenue counts only payments verified with a real provider; demo and complimentary plans are excluded." />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Users" value={m.users} />
        <Stat label="Businesses" value={m.businesses} hint={`${m.active_businesses_30d} got a review in the last 30 days`} href="/admin/businesses" />
        <Stat label="Reviews" value={m.reviews_total} hint={`${m.reviews_this_month} this month (Lagos time)`} />
        <Stat label="Near monthly limit" value={m.near_limit} hint="80% or more of allowance used" href="/admin/businesses?near=1" />
        <Stat label="Paying subscriptions" value={m.paid_subscriptions} hint="Running paid plan with a verified payment" />
        <Stat label="Complimentary plans" value={m.complimentary_plans} hint="Paid plan with no real payment (not revenue)" />
        <Stat label="Verified revenue" value={formatNaira(m.revenue_kobo)} hint={`${formatNaira(m.revenue_this_month_kobo)} this month`} />
        <Stat label="Demo payments" value={m.demo_payments} hint="Simulated, never counted as revenue" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Plans in use">
          <ul className="grid gap-1 text-sm">
            {Object.entries(m.plans).sort((a, b) => b[1] - a[1]).map(([plan, n]) => (
              <li key={plan} className="flex justify-between"><Link href={`/admin/businesses?plan=${plan}`} className="capitalize hover:underline">{plan}</Link><span className="tabular-nums">{n}</span></li>
            ))}
          </ul>
        </Section>
        <Section title="Referrals" actions={<Link href="/admin/referrals" className="text-xs underline">Review</Link>}>
          <ul className="grid gap-1 text-sm">
            {["pending", "qualified", "rewarded", "rejected"].map((s) => (
              <li key={s} className="flex justify-between capitalize"><span>{s}</span><span className="tabular-nums">{m.referrals[s] ?? 0}</span></li>
            ))}
          </ul>
        </Section>
        <Section title="Recent sign-ups" actions={<Link href="/admin/businesses" className="text-xs underline">All</Link>}>
          <ul className="grid gap-2 text-sm">
            {rows.map((b) => (
              <li key={b.id}>
                <Link href={`/admin/businesses/${b.id}`} className="font-medium hover:underline">{b.name}</Link>
                <p className="text-xs text-muted-foreground">{formatDate(b.created_at)} · {b.plan_code} · {b.reviews_this_month}/{b.review_limit} this month{b.last_review_at ? ` · last review ${formatDate(b.last_review_at)}` : ""}</p>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </>
  );
}
