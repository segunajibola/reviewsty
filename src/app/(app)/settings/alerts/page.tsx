import type { Metadata } from "next";
import { growthReady, requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isPushConfigured, serverEnv } from "@/lib/server-env";
import { MigrationNotice, Section } from "@/components/app/bits";
import { ActionButton } from "@/components/app/action-button";
import { PushToggle } from "@/components/app/push-toggle";
import { removePushSubscriptionById, sendTestAlert, setPushPreference } from "@/app/actions/growth";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Alerts" };

function deviceName(ua: string | null) {
  if (!ua) return "Unknown device";
  const os = /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Device";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${browser} on ${os}`;
}

export default async function AlertsPage() {
  const ws = await requireWorkspace();
  if (!growthReady(ws)) return <MigrationNotice />;
  const supabase = await createClient();
  const { data } = await supabase
    .from("push_subscriptions")
    .select("id, user_agent, notify_negative, created_at, last_success_at")
    .eq("user_id", ws.userId)
    .order("created_at", { ascending: false });
  const devices = (data ?? []) as { id: string; user_agent: string | null; notify_negative: boolean; created_at: string; last_success_at: string | null }[];

  return (
    <div className="grid max-w-2xl gap-6">
      <Section title="Alerts for feedback that needs attention" description="Get a notification on your phone or computer when a customer leaves a low rating or negative feedback.">
        <div className="grid gap-4 text-sm">
          <p className="text-muted-foreground">
            You&apos;ll always see these on your dashboard under <strong className="text-foreground">Needs attention</strong>, even without alerts. Alerts never include the
            customer&apos;s words, because lock screens can be seen by others. Each review alerts you once.
          </p>
          {isPushConfigured ? (
            <PushToggle vapidPublicKey={serverEnv.vapidPublicKey} />
          ) : (
            <p className="rounded-lg border border-dashed p-3 text-muted-foreground">
              Browser alerts aren&apos;t set up on this server yet. The site owner needs to add <code>NEXT_PUBLIC_VAPID_PUBLIC_KEY</code>, <code>VAPID_PRIVATE_KEY</code> and{" "}
              <code>VAPID_SUBJECT</code> (see README).
            </p>
          )}
        </div>
      </Section>

      {devices.length > 0 && (
        <Section title="Your devices" actions={isPushConfigured ? <ActionButton size="sm" variant="outline" action={sendTestAlert}>Send a test alert</ActionButton> : undefined}>
          <ul className="divide-y text-sm">
            {devices.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-medium">{deviceName(d.user_agent)}</p>
                  <p className="text-xs text-muted-foreground">
                    Added {formatDate(d.created_at)}
                    {d.last_success_at ? ` · last alert ${formatDate(d.last_success_at)}` : ""}
                    {!d.notify_negative && " · paused"}
                  </p>
                </div>
                <div className="flex gap-2">
                  <ActionButton size="sm" variant="ghost" action={setPushPreference.bind(null, d.id, !d.notify_negative)}>
                    {d.notify_negative ? "Pause" : "Resume"}
                  </ActionButton>
                  <ActionButton size="sm" variant="ghost" action={removePushSubscriptionById.bind(null, d.id)}>
                    Remove
                  </ActionButton>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
