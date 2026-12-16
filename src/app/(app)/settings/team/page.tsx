import type { Metadata } from "next";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { removeMember, revokeInvite } from "@/app/actions/business";
import { Badge } from "@/components/ui/badge";
import { ActionButton } from "@/components/app/action-button";
import { Section, UpgradeCard } from "@/components/app/bits";
import { InviteCreator } from "@/components/app/settings-forms";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  const ws = await requireWorkspace();
  const supabase = await createClient();
  const { data: members } = await supabase.from("business_members").select("user_id, role, created_at").eq("business_id", ws.business.id).order("created_at");
  const ids = (members ?? []).map((m) => m.user_id);
  const [{ data: profiles }, { data: invites }] = await Promise.all([
    ids.length ? supabase.from("profiles").select("id, full_name").in("id", ids) : Promise.resolve({ data: [] as { id: string; full_name: string | null }[] }),
    ws.isManager
      ? supabase.from("business_invitations").select("id, role, note, expires_at, accepted_at").eq("business_id", ws.business.id).is("accepted_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as { id: string; role: string; note: string | null; expires_at: string; accepted_at: string | null }[] }),
  ]);
  const name = (id: string) => (profiles ?? []).find((p) => p.id === id)?.full_name || "Team member";
  const limit = ws.entitlements.member_limit;
  const count = (members ?? []).length + (invites ?? []).length;

  return (
    <div className="grid max-w-3xl gap-6">
      <Section title="Members" description={`${(members ?? []).length} of ${limit} seats used.`}>
        <ul className="divide-y rounded-lg border">
          {(members ?? []).map((m) => (
            <li key={m.user_id} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div>
                <p className="text-sm font-medium">{name(m.user_id)}{m.user_id === ws.userId && <span className="text-muted-foreground"> (you)</span>}</p>
                <p className="text-xs text-muted-foreground">Joined {formatDate(m.created_at)}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="capitalize">{m.role}</Badge>
                {ws.isManager && m.role !== "owner" && m.user_id !== ws.userId && (
                  <ActionButton size="sm" variant="ghost" action={removeMember.bind(null, m.user_id)} confirm={{ title: `Remove ${name(m.user_id)}?`, description: "They lose access to this business immediately.", confirmLabel: "Remove", destructive: true }}>Remove</ActionButton>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Section>

      {!ws.can("team") ? (
        <UpgradeCard feature="team" />
      ) : ws.isManager ? (
        <Section title="Invite someone" description={count >= limit ? "All seats are taken. Remove a member or revoke an invite first." : undefined}>
          <InviteCreator disabled={count >= limit} />
          {(invites ?? []).length > 0 && (
            <div className="mt-5">
              <p className="mb-2 text-sm font-medium">Pending invites</p>
              <ul className="divide-y rounded-lg border">
                {(invites ?? []).map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                    <span>{i.note || "Invite link"} · <span className="capitalize">{i.role}</span> <span className="text-xs text-muted-foreground">· expires {formatDate(i.expires_at)}</span></span>
                    <ActionButton size="sm" variant="ghost" action={revokeInvite.bind(null, i.id)}>Revoke</ActionButton>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>
      ) : null}
    </div>
  );
}
