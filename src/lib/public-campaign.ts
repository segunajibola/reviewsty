import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PublicCampaignRow } from "@/types/db";

/** Loads a campaign for the public page/API (service role; returns display-safe data + business_id for server use). */
export const loadPublicCampaign = cache(async (slug: string): Promise<PublicCampaignRow | null> => {
  if (!/^[a-z0-9-]{6,64}$/i.test(slug)) return null;
  const { data, error } = await createAdminClient().rpc("public_campaign", { p_slug: slug } as never);
  if (error) {
    // Log the database reason (no secrets in it) so failures can be diagnosed.
    console.error("[public_campaign]", error.code, error.message);
    throw new Error("Could not load campaign");
  }
  return (data as PublicCampaignRow | null) ?? null;
});

export function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers } });
}
