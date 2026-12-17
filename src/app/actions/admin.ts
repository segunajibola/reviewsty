"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePlatformAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionState } from "@/lib/action";

/** Applies the one-free-month reward for a qualified referral (once; enforced in SQL). */
export async function applyReferralReward(referralId: string): Promise<ActionState> {
  await requirePlatformAdmin();
  if (!z.uuid().safeParse(referralId).success) return { error: "Unknown referral." };
  const { data, error } = await createAdminClient().rpc("apply_referral_reward" as never, { p_referral: referralId } as never);
  if (error) return { error: error.message.replace(/^.*?: /, "") || "Could not apply the reward." };
  revalidatePath("/admin/referrals");
  return { ok: true, message: (data as { note?: string } | null)?.note ?? "Reward applied." };
}

export async function rejectReferral(referralId: string): Promise<ActionState> {
  await requirePlatformAdmin();
  if (!z.uuid().safeParse(referralId).success) return { error: "Unknown referral." };
  const { data, error } = await createAdminClient()
    .from("referrals")
    .update({ status: "rejected", reject_reason: "admin_review" } as never)
    .eq("id", referralId)
    .in("status", ["pending", "qualified"])
    .select("id");
  if (error) return { error: "Could not update the referral." };
  if (!data?.length) return { error: "Only pending or qualified referrals can be rejected." };
  revalidatePath("/admin/referrals");
  return { ok: true, message: "Referral marked as not eligible." };
}
