import { createBrowserClient } from "@supabase/ssr";
import { publicEnv } from "@/lib/env";

let client: ReturnType<typeof createBrowserClient> | undefined;

/** Browser client (publishable key; RLS applies). Used for logo uploads. */
export function createClient() {
  if (!publicEnv.supabaseUrl || !publicEnv.supabaseKey) {
    // Public values are copied into the browser bundle at build time, and only with the NEXT_PUBLIC_ prefix.
    throw new Error("Supabase isn't configured for the browser. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (with the NEXT_PUBLIC_ prefix), then rebuild.");
  }
  client ??= createBrowserClient(publicEnv.supabaseUrl, publicEnv.supabaseKey);
  return client;
}
