import type { Metadata } from "next";
import { Gift } from "lucide-react";
import { growthReady, requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/request";
import { formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { EmptyState, MigrationNotice, Section } from "@/components/app/bits";
import { CopyButton } from "@/components/app/copy-button";

export const metadata: Metadata = { title: "Refer a business" };

const STATUS: Record<string, { label: string; hint: string; className: string }> = {
  pending: { label: "Joined", hint: "Signed up. Qualifies when they make their first paid payment.", className: "bg-muted text-muted-foreground" },
  qualified: { label: "Qualified", hint: "They paid. Your free month is being reviewed.", className: "border-amber-200 bg-amber-50 text-amber-800" },
  rewarded: { label: "Rewarded", hint: "Your free month has been added.", className: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  rejected: { label: "Not eligible", hint: "", className: "border-red-200 bg-red-50 text-red-800" },
};

const REJECT: Record<string, string> = { self_referral: "Same owner or team as your business." };

export default async function ReferralsPage() {
  const ws = await requireWorkspace();
  if (!growthReady(ws)) return <MigrationNotice />;
  const supabase = await createClient();
  const { data } = await supabase
    .from("referrals")
    .select("id, status, reject_reason, created_at, qualified_at, rewarded_at, reward_note")
    .eq("referrer_business_id", ws.business.id)
    .order("created_at", { ascending: false });
  const rows = (data ?? []) as { id: string; status: string; reject_reason: string | null; created_at: string; qualified_at: string | null; rewarded_at: string | null; reward_note: string | null }[];
  const link = `${await siteOrigin()}/register?ref=${ws.business.referral_code}`;
  const message = `I use Reviewsty to collect customer feedback for ${ws.business.name}. It shows what customers really think and what to fix. Try it free: ${link}`;

  return (
    <div className="grid max-w-3xl gap-6">
      <Section title="Refer another business" description="Get one free month when a business you refer pays for a plan.">
        <div className="grid gap-4 text-sm">
          <div className="grid gap-1.5">
            <p className="text-xs text-muted-foreground">Your referral link</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="rounded-md bg-muted px-2 py-1.5 text-xs break-all">{link}</code>
              <CopyButton text={link} label="Copy link" />
              <a
                href={`https://wa.me/?text=${encodeURIComponent(message)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-7 items-center rounded-md border px-2.5 text-xs font-medium hover:bg-muted"
              >
                Share on WhatsApp
              </a>
            </div>
            <p className="text-xs text-muted-foreground">Code: {ws.business.referral_code}</p>
          </div>
          <div className="rounded-lg bg-muted/50 p-3">
            <p className="font-medium">How it works</p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-muted-foreground">
              <li>A business signs up with your link and creates their workspace.</li>
              <li>When they make their first real payment for Pro or Business, the referral qualifies.</li>
              <li>We add one free month to your plan (or give you a month of Pro if you&apos;re on Free). Rewards are checked by our team first, usually within a few days.</li>
            </ol>
            <p className="mt-2 text-xs text-muted-foreground">Your own businesses or team members don&apos;t count. Each business can only be referred once.</p>
          </div>
        </div>
      </Section>
      <Section title={`Your referrals (${rows.length})`}>
        {rows.length === 0 ? (
          <EmptyState icon={Gift} title="No referrals yet" description="Share your link with other business owners you know." />
        ) : (
          <ul className="divide-y text-sm">
            {rows.map((r) => {
              const s = STATUS[r.status] ?? STATUS.pending;
              return (
                <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
                  <div>
                    <p>A business joined on {formatDate(r.created_at)}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.status === "rejected" ? REJECT[r.reject_reason ?? ""] ?? "Not eligible." : r.status === "rewarded" ? r.reward_note ?? s.hint : s.hint}
                    </p>
                  </div>
                  <Badge variant="outline" className={s.className}>{s.label}</Badge>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}
