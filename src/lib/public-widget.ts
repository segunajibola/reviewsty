import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/server-env";

export interface PublicWidget {
  business_name: string;
  logo_path: string | null;
  brand_color: string | null;
  reviews: { token: string; quote: string; display_name: string | null; rating: number | null; created_at: string }[];
}

/**
 * Reviews for the website widget: only shares the owner published AND the
 * customer agreed to (checked in SQL). Null when the widget is turned off.
 */
export const loadPublicWidget = cache(async (token: string): Promise<PublicWidget | null> => {
  if (!isServiceRoleConfigured || !/^[a-z0-9]{12,32}$/.test(token)) return null;
  const { data, error } = await createAdminClient().rpc("public_widget" as never, { p_token: token } as never);
  if (error) return null;
  return (data as PublicWidget | null) ?? null;
});
