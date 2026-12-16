import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/server-env";
import type { PublicReviewShare } from "@/types/db";

/** Loads a live (not revoked, customer-consented) review share for the public card page. */
export const loadPublicShare = cache(async (token: string): Promise<PublicReviewShare | null> => {
  if (!isServiceRoleConfigured || !/^[a-z0-9]{8,32}$/i.test(token)) return null;
  const { data, error } = await createAdminClient().rpc("public_review_share", { p_token: token } as never);
  if (error) throw new Error("Could not load shared review");
  return (data as PublicReviewShare | null) ?? null;
});
