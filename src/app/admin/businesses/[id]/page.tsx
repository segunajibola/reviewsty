import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatNaira } from "@/lib/plans";
import { formatDate, formatDateTime } from "@/lib/format";
import { PageHeader, Section, Stat } from "@/components/app/bits";

export const dynamic = "force-dynamic";

export default async function AdminBusinessDetail({ params }: PageProps<"/admin/businesses/[id]">) {
  await requirePlatformAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const admin = createAdminClient();
  const { data: biz } = await admin.from("businesses").select("id, name, industry, business_type, location, created_at, owner_id").eq("id", id).maybeSingle();
  if (!biz) notFound();
  const b = biz as { id: string; name: string; industry: string; business_type: string; location: string | null; created_at: string; owner_id: string };
  const [{ data: row }, { data: ent }, { data: txs }, { count: campaigns }, { count: members }, { data: refs }] = await Promise.all([
    admin.rpc("platform_businesses" as never, { p_search: b.name, p_limit: 20 } as never),
    admin.rpc("business_entitlements", { p_business: id } as never),
    admin.from("payment_transactions").select("reference, provider, amount_kobo, status, purpose, created_at, paid_at").eq("business_id", id).order("created_at", { ascending: false }).limit(20),
    admin.from("campaigns").select("id", { count: "exact", head: true }).eq("business_id", id),
    admin.from("business_members").select("user_id", { count: "exact", head: true }).eq("business_id", id),
    admin.from("referrals").select("id, status, created_at").or(`referrer_business_id.eq.${id},referred_business_id.eq.${id}`),
  ]);
  const info = ((row ?? []) as { id: string; owner_email: string; reviews_total: number; last_review_at: string | null; revenue_kobo: number }[]).find((r) => r.id === id);
  const e = ent as { plan_name: string; reviews_used: number; review_limit: number; subscription: { status: string; current_period_end: string | null; provider: string | null } | null } | null;
  const payments = (txs ?? []) as { reference: string; provider: string; amount_kobo: number; status: string; purpose: string; created_at: string; paid_at: string | null }[];

  return (
    <>
      <Link href="/admin/businesses" className="text-sm text-muted-foreground hover:underline">← Businesses</Link>
      <PageHeader title={b.name} description={`${b.industry} · ${b.business_type}${b.location ? ` · ${b.location}` : ""} · joined ${formatDate(b.created_at)}`} />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Plan" value={e?.plan_name ?? "—"} hint={e?.subscription ? `${e.subscription.status}${e.subscription.current_period_end ? ` until ${formatDate(e.subscription.current_period_end)}` : " · no end date"}` : undefined} />
        <Stat label="This month" value={`${e?.reviews_used ?? 0}/${e?.review_limit ?? 0}`} hint="reviews used" />
        <Stat label="All reviews" value={info?.reviews_total ?? 0} hint={info?.last_review_at ? `last ${formatDate(info.last_review_at)}` : "none yet"} />
        <Stat label="Verified revenue" value={formatNaira(info?.revenue_kobo ?? 0)} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Account">
          <dl className="grid grid-cols-[120px_1fr] gap-y-1 text-sm">
            <dt className="text-muted-foreground">Owner</dt><dd>{info?.owner_email ?? "—"}</dd>
            <dt className="text-muted-foreground">Team members</dt><dd>{members ?? 0}</dd>
            <dt className="text-muted-foreground">Campaigns</dt><dd>{campaigns ?? 0}</dd>
            <dt className="text-muted-foreground">Referrals</dt><dd>{(refs ?? []).length ? (refs as { status: string }[]).map((r) => r.status).join(", ") : "none"}</dd>
          </dl>
        </Section>
        <Section title="Payments" description="Demo payments are simulations and never count as revenue.">
          {payments.length === 0 ? <p className="text-sm text-muted-foreground">No payments.</p> : (
            <ul className="grid gap-1.5 text-sm">
              {payments.map((p) => (
                <li key={p.reference} className="flex flex-wrap justify-between gap-2">
                  <span>{formatDateTime(p.paid_at ?? p.created_at)} · {p.provider}{p.provider === "demo" ? " (simulated)" : ""}</span>
                  <span className="tabular-nums">{formatNaira(p.amount_kobo)} · {p.status}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
