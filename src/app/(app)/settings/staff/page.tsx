import type { Metadata } from "next";
import Link from "next/link";
import { growthReady, requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState, MigrationNotice, Section, UpgradeCard } from "@/components/app/bits";
import { ActionButton } from "@/components/app/action-button";
import { StaffForm } from "@/components/app/growth-forms";
import { removeStaffMember, rescanStaffMentions, setStaffActive } from "@/app/actions/growth";
import { STAFF_MIN_SAMPLE } from "@/lib/staff";
import { Users } from "lucide-react";

export const metadata: Metadata = { title: "Staff names" };

export default async function StaffSettingsPage() {
  const ws = await requireWorkspace();
  if (!growthReady(ws)) return <MigrationNotice />;
  if (!ws.can("staff_mentions")) return <UpgradeCard feature="staff_mentions" />;
  const supabase = await createClient();
  const { data } = await supabase.from("staff_members").select("id, name, aliases, is_active").eq("business_id", ws.business.id).order("name");
  const staff = (data ?? []) as { id: string; name: string; aliases: string[]; is_active: boolean }[];

  return (
    <div className="grid max-w-3xl gap-6">
      <Section title="Staff names" description="Add the names customers use for your team, so you can see when someone is praised or needs support.">
        <div className="grid gap-4">
          <StaffForm disabled={!ws.isManager} />
          <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
            <li>We only count a mention when a customer actually writes the name. We never guess who &ldquo;the waiter&rdquo; was.</li>
            <li>Each mention keeps the customer&apos;s exact sentence so you can read it yourself.</li>
            <li>Tone is an automatic estimate from that sentence. Below {STAFF_MIN_SAMPLE} mentions, we show the reviews but no verdict.</li>
            <li>Use this to coach and thank people, not to judge anyone on one review.</li>
          </ul>
          <p className="text-xs text-muted-foreground">
            New reviews are checked automatically. See results on <Link href="/analytics/staff" className="underline">Analytics → Staff</Link>.
          </p>
        </div>
      </Section>
      <Section title={`Your team (${staff.length})`} actions={ws.isManager && staff.length > 0 ? <ActionButton size="sm" variant="outline" action={rescanStaffMentions}>Check past reviews</ActionButton> : undefined}>
        {staff.length === 0 ? (
          <EmptyState icon={Users} title="No names yet" description="Add a name above to start." />
        ) : (
          <ul className="divide-y text-sm">
            {staff.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-medium">
                    {s.name} {!s.is_active && <span className="text-xs font-normal text-muted-foreground">(off)</span>}
                  </p>
                  {s.aliases.length > 0 && <p className="text-xs text-muted-foreground">Also: {s.aliases.join(", ")}</p>}
                </div>
                {ws.isManager && (
                  <div className="flex gap-1">
                    <ActionButton size="sm" variant="ghost" action={setStaffActive.bind(null, s.id, !s.is_active)}>
                      {s.is_active ? "Turn off" : "Turn on"}
                    </ActionButton>
                    <ActionButton size="sm" variant="ghost" action={removeStaffMember.bind(null, s.id)} confirm={{ title: `Remove ${s.name}?`, description: "Past mentions stay on the reviews but won't be linked to this name.", confirmLabel: "Remove", destructive: true }}>
                      Remove
                    </ActionButton>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
