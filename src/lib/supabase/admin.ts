/**
 * Service-role client. BYPASSES RLS — server-only, and only used for:
 *   - the public review API (calls SECURITY DEFINER RPCs granted to service_role),
 *   - writing validated AI output,
 *   - billing (payment verification, webhooks, subscription changes).
 * Callers must perform their own authorization before using it.
 */
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import { serverEnv, isServiceRoleConfigured } from "@/lib/server-env";

export class ServiceRoleNotConfiguredError extends Error {
  constructor() {
    super("SUPABASE_SERVICE_ROLE_KEY is not configured on the server.");
  }
}

let admin: ReturnType<typeof createClient> | undefined;

export function createAdminClient() {
  if (!isServiceRoleConfigured || !publicEnv.supabaseUrl) throw new ServiceRoleNotConfiguredError();
  admin ??= createClient(publicEnv.supabaseUrl, serverEnv.supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return admin;
}
