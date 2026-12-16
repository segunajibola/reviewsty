import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app/bits";
import { CampaignForm } from "@/components/app/campaign-form";
import { updateCampaign } from "@/app/actions/campaigns";
import type { Campaign, CampaignQuestion } from "@/types/db";
import type { CampaignInput } from "@/lib/validation";

export const metadata: Metadata = { title: "Edit campaign" };

export default async function EditCampaignPage({ params }: PageProps<"/campaigns/[id]/edit">) {
  const { id } = await params;
  const ws = await requireWorkspace();
  const supabase = await createClient();
  const [{ data: c }, { data: qs }, { data: locations }] = await Promise.all([
    supabase.from("campaigns").select("*").eq("id", id).eq("business_id", ws.business.id).maybeSingle(),
    supabase.from("campaign_questions").select("*").eq("campaign_id", id).order("position"),
    supabase.from("business_locations").select("id, name").eq("business_id", ws.business.id).order("name"),
  ]);
  if (!c) notFound();
  const campaign = c as Campaign;
  async function save(v: CampaignInput) {
    "use server";
    return updateCampaign(id, v);
  }
  return (
    <div className="max-w-3xl">
      <PageHeader title={`Edit: ${campaign.name}`} description="Changes apply to new submissions. Past answers keep the question wording they were given with." />
      <CampaignForm
        action={save}
        submitLabel="Save changes"
        locations={locations ?? []}
        conversationAvailable={ws.can("ai_conversation")}
        defaults={{
          name: campaign.name,
          purpose: campaign.purpose as CampaignInput["purpose"],
          description: campaign.description,
          thank_you_message: campaign.thank_you_message ?? "",
          ask_rating: campaign.ask_rating,
          allow_conversation: campaign.allow_conversation,
          status: campaign.status,
          location_id: campaign.location_id ?? "",
          questions: ((qs ?? []) as CampaignQuestion[]).map((q) => ({ id: q.id, prompt: q.prompt, kind: q.kind, required: q.required })),
        }}
      />
    </div>
  );
}
