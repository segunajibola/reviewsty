"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/auth";
import { checkManager } from "@/lib/entitlements";
import { friendlyDbError, type ActionState } from "@/lib/action";
import { campaignSchema, fieldErrors } from "@/lib/validation";

function limitError(error: { message?: string } | null) {
  return !!error?.message && /active campaign/i.test(error.message);
}

export async function createCampaign(input: unknown): Promise<ActionState> {
  const ws = await requireWorkspace();
  const parsed = campaignSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), error: "Please fix the highlighted fields." };
  const c = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campaigns")
    .insert({
      business_id: ws.business.id,
      name: c.name,
      purpose: c.purpose,
      description: c.description,
      thank_you_message: c.thank_you_message ?? null,
      status: c.status,
      ask_rating: c.ask_rating,
      allow_conversation: c.allow_conversation,
      location_id: c.location_id ?? null,
    })
    .select("id")
    .single();
  if (error || !data) return { error: friendlyDbError(error), upgrade: limitError(error) };

  if (c.questions.length) {
    const { error: qErr } = await supabase.from("campaign_questions").insert(
      c.questions.map((q, i) => ({ campaign_id: data.id, business_id: ws.business.id, position: i, prompt: q.prompt, kind: q.kind, required: q.required })),
    );
    if (qErr) {
      await supabase.from("campaigns").delete().eq("id", data.id);
      return { error: friendlyDbError(qErr, "Couldn't save the questions.") };
    }
  }
  revalidatePath("/campaigns");
  redirect(`/campaigns/${data.id}?created=1`);
}

export async function updateCampaign(id: string, input: unknown): Promise<ActionState> {
  const ws = await requireWorkspace();
  const parsed = campaignSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), error: "Please fix the highlighted fields." };
  const c = parsed.data;
  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("campaigns")
    .update({
      name: c.name,
      purpose: c.purpose,
      description: c.description,
      thank_you_message: c.thank_you_message ?? null,
      status: c.status,
      ask_rating: c.ask_rating,
      allow_conversation: c.allow_conversation,
      location_id: c.location_id ?? null,
    })
    .eq("id", id)
    .eq("business_id", ws.business.id)
    .select("id");
  if (error) return { error: friendlyDbError(error), upgrade: limitError(error) };
  if (!updated?.length) return { error: "Campaign not found." };

  // Sync questions: update kept, insert new, delete removed.
  const { data: existing } = await supabase.from("campaign_questions").select("id").eq("campaign_id", id);
  const keepIds = new Set(c.questions.map((q) => q.id).filter(Boolean) as string[]);
  const toDelete = (existing ?? []).map((q) => q.id as string).filter((qid) => !keepIds.has(qid));
  if (toDelete.length) {
    const { error: dErr } = await supabase.from("campaign_questions").delete().in("id", toDelete).eq("campaign_id", id);
    if (dErr) return { error: friendlyDbError(dErr) };
  }
  for (const [i, q] of c.questions.entries()) {
    if (q.id && (existing ?? []).some((e) => e.id === q.id)) {
      const { error: uErr } = await supabase
        .from("campaign_questions")
        .update({ position: i, prompt: q.prompt, kind: q.kind, required: q.required })
        .eq("id", q.id)
        .eq("campaign_id", id);
      if (uErr) return { error: friendlyDbError(uErr) };
    } else {
      const { error: iErr } = await supabase
        .from("campaign_questions")
        .insert({ campaign_id: id, business_id: ws.business.id, position: i, prompt: q.prompt, kind: q.kind, required: q.required });
      if (iErr) return { error: friendlyDbError(iErr) };
    }
  }
  revalidatePath(`/campaigns/${id}`);
  revalidatePath("/campaigns");
  return { ok: true, message: "Campaign saved." };
}

export async function setCampaignStatus(id: string, status: "active" | "paused"): Promise<ActionState> {
  const ws = await requireWorkspace();
  if (status !== "active" && status !== "paused") return { error: "Invalid status." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("campaigns").update({ status }).eq("id", id).eq("business_id", ws.business.id).select("id");
  if (error) return { error: friendlyDbError(error), upgrade: limitError(error) };
  if (!data?.length) return { error: "Campaign not found." };
  revalidatePath("/campaigns");
  return { ok: true, message: status === "active" ? "Campaign activated. Its link accepts feedback again." : "Campaign paused. Its link no longer accepts feedback." };
}

export async function deleteCampaign(id: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws);
  if (denied) return denied;
  const supabase = await createClient();
  const { data, error } = await supabase.from("campaigns").delete().eq("id", id).eq("business_id", ws.business.id).select("id");
  if (error) return { error: friendlyDbError(error) };
  if (!data?.length) return { error: "Campaign not found." };
  revalidatePath("/campaigns");
  redirect("/campaigns?deleted=1");
}
