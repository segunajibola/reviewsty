import Link from "next/link";
import { requirePlatformAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { ActionButton } from "@/components/app/action-button";
import { MigrationNotice, PageHeader, Section } from "@/components/app/bits";
import { applyReferralReward, rejectReferral } from "@/app/actions/admin";

export const dynamic = "force-dynamic";

type Ref = {
  id: string; status: string; reject_reason: string | null; created_at: string; qualified_at: string | null; rewarded_at: string | null; reward_note: string | null; qualifying_reference: string | null;
  referrer: { id: string; name: string } | null; referred: { id: string; name: string } | null;
};

export default async function AdminReferrals() {
  await requirePlatformAdmin();
  const { data, error } = await createAdminClient()
    .from("referrals")
    .select("id, status, reject_reason, created_at, qualified_at, rewarded_at, reward_note, qualifying_reference, referrer:businesses!referrals_referrer_business_id_fkey(id, name), referred:businesses!referrals_referred_business_id_fkey(id, name)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return <><PageHeader title="Referrals" /><MigrationNotice /></>;
  const rows = (data ?? []) as unknown as Ref[];
  const qualified = rows.filter((r) => r.status === "qualified");

  return (
    <>
      <PageHeader
        title="Referrals"
        description="A referral qualifies automatically after the referred business makes a real, verified payment. Rewards (one free month for the referrer) are applied here by hand after a quick check, and only once."
      />
      <Section title={`Waiting for a reward (${qualified.length})`} className="mb-6">
        {qualified.length === 0 ? <p className="text-sm text-muted-foreground">Nothing to review.</p> : (
          <ul className="divide-y text-sm">
            {qualified.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p>
                    <Link href={`/admin/businesses/${r.referrer?.id}`} className="font-medium hover:underline">{r.referrer?.name}</Link> referred{" "}
                    <Link href={`/admin/businesses/${r.referred?.id}`} className="font-medium hover:underline">{r.referred?.name}</Link>
                  </p>
                  <p className="text-xs text-muted-foreground">Joined {formatDate(r.created_at)} · paid {formatDate(r.qualified_at)} · payment {r.qualifying_reference}</p>
                </div>
                <div className="flex gap-2">
                  <ActionButton size="sm" action={applyReferralReward.bind(null, r.id)} confirm={{ title: "Give the referrer one free month?", description: "This extends their running paid plan by a month, or gives a month of Pro if they're on Free. It can only be done once.", confirmLabel: "Apply reward" }}>Apply reward</ActionButton>
                  <ActionButton size="sm" variant="ghost" action={rejectReferral.bind(null, r.id)} confirm={{ title: "Mark as not eligible?", confirmLabel: "Mark not eligible", destructive: true }}>Reject</ActionButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="All referrals">
        {rows.length === 0 ? <p className="text-sm text-muted-foreground">No referrals yet.</p> : (
          <ul className="divide-y text-sm">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{r.referrer?.name} → {r.referred?.name} <span className="text-xs text-muted-foreground">· {formatDate(r.created_at)}{r.reward_note ? ` · ${r.reward_note}` : ""}{r.reject_reason ? ` · ${r.reject_reason.replace("_", " ")}` : ""}</span></span>
                <Badge variant="outline" className="capitalize">{r.status}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
