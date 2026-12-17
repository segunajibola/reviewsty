import type { Metadata } from "next";
import Link from "next/link";
import { growthReady, requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/request";
import { MigrationNotice, Section } from "@/components/app/bits";
import { ActionButton } from "@/components/app/action-button";
import { WidgetBuilder } from "@/components/app/widget-builder";
import { setWidgetEnabled } from "@/app/actions/growth";

export const metadata: Metadata = { title: "Website widget" };

export default async function WidgetSettingsPage() {
  const ws = await requireWorkspace();
  if (!growthReady(ws)) return <MigrationNotice />;
  const supabase = await createClient();
  const { count } = await supabase
    .from("review_shares")
    .select("id", { count: "exact", head: true })
    .eq("business_id", ws.business.id)
    .is("revoked_at", null);
  const enabled = !!ws.business.widget_enabled;
  const src = `${await siteOrigin()}/embed/${ws.business.widget_token}`;

  return (
    <div className="grid max-w-3xl gap-6">
      <Section
        title="Show reviews on your website"
        description="A small box with your shared reviews that you paste into your own website."
        actions={
          ws.isManager ? (
            <ActionButton
              size="sm"
              variant={enabled ? "outline" : "default"}
              action={setWidgetEnabled.bind(null, !enabled)}
              confirm={enabled ? { title: "Turn off the widget?", description: "It will disappear from any website it's on. You can turn it back on later.", confirmLabel: "Turn off" } : undefined}
            >
              {enabled ? "Turn off" : "Turn on"}
            </ActionButton>
          ) : undefined
        }
      >
        <div className="grid gap-3 text-sm">
          <p>
            Status: <strong>{enabled ? "On" : "Off"}</strong> · {count ?? 0} review{count === 1 ? "" : "s"} shared
          </p>
          <p className="text-muted-foreground">
            The widget only shows reviews that the customer agreed to share <em>and</em> that you chose to share from a review&apos;s page. It never shows private
            feedback, phone numbers or ratings you didn&apos;t share. Stop sharing a review and it disappears within a few minutes.
          </p>
          {(count ?? 0) === 0 && (
            <p className="rounded-lg border border-dashed p-3 text-muted-foreground">
              You haven&apos;t shared any reviews yet. Open a review where the customer agreed to sharing and use <strong>Share publicly</strong>.{" "}
              <Link href="/reviews" className="underline">Go to reviews</Link>
            </p>
          )}
        </div>
      </Section>
      {enabled && <WidgetBuilder src={src} />}
    </div>
  );
}
