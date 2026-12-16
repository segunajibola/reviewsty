"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/auth";
import { checkFeature, checkManager } from "@/lib/entitlements";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, type ActionState } from "@/lib/action";
import { fieldErrors, shareSchema } from "@/lib/validation";
import { siteOrigin } from "@/lib/request";

/**
 * Review sharing. The database enforces the important rules (customer consent,
 * verbatim quote, derived name); these actions add the role and plan checks
 * and friendly messages.
 */
export async function saveShare(reviewId: string, input: unknown): Promise<ActionState<{ url: string }>> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws) ?? checkFeature(ws, "review_sharing");
  if (denied) return denied;
  const parsed = shareSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();

  const { data: existing } = await supabase.from("review_shares").select("id").eq("review_id", reviewId).eq("business_id", ws.business.id).maybeSingle();
  const res = existing
    ? await supabase.from("review_shares").update({ quote: parsed.data.quote, attribution: parsed.data.attribution, revoked_at: null }).eq("id", existing.id).select("token").single()
    : await supabase.from("review_shares").insert({ business_id: ws.business.id, review_id: reviewId, quote: parsed.data.quote, attribution: parsed.data.attribution }).select("token").single();
  if (res.error || !res.data) return { error: friendlyDbError(res.error) };

  revalidatePath(`/reviews/${reviewId}`);
  return { ok: true, message: existing ? "Share updated." : "Share link ready.", data: { url: `${await siteOrigin()}/s/${res.data.token}` } };
}

export async function stopSharing(reviewId: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws);
  if (denied) return denied;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("review_shares")
    .update({ revoked_at: new Date().toISOString() })
    .eq("review_id", reviewId)
    .eq("business_id", ws.business.id)
    .select("id");
  if (error) return { error: friendlyDbError(error) };
  if (!data?.length) return { error: "This review isn't shared." };
  revalidatePath(`/reviews/${reviewId}`);
  return { ok: true, message: "Sharing stopped. The public link no longer works." };
}
