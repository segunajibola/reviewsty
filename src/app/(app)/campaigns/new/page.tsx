import type { Metadata } from "next";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app/bits";
import { CampaignForm } from "@/components/app/campaign-form";
import { createCampaign } from "@/app/actions/campaigns";

export const metadata: Metadata = { title: "New campaign" };

export default async function NewCampaignPage() {
  const ws = await requireWorkspace();
  const supabase = await createClient();
  const { data: locations } = await supabase.from("business_locations").select("id, name").eq("business_id", ws.business.id).order("name");
  const { campaign_limit, active_campaigns } = ws.entitlements;
  const atLimit = campaign_limit !== null && active_campaigns >= campaign_limit;
  return (
    <div className="max-w-3xl">
      <PageHeader title="New campaign" description="Set up what you want to ask. You'll get a link, QR code and WhatsApp message next." />
      <CampaignForm
        action={createCampaign}
        submitLabel="Create campaign"
        locations={locations ?? []}
        conversationAvailable={ws.can("ai_conversation")}
        defaults={atLimit ? { status: "paused" } : undefined}
      />
    </div>
  );
}
