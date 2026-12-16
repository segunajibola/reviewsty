/**
 * Supabase client acting AS THE SIGNED-IN USER (publishable key + auth
 * cookies). Postgres RLS decides what each user can read and write.
 */
import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { publicEnv, isSupabaseConfigured } from "@/lib/env";

export class SupabaseNotConfiguredError extends Error {
  constructor() {
    super("Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  }
}

export async function createClient() {
  // Read cookies first so pages using this client always render dynamically.
  const cookieStore = await cookies();
  if (!isSupabaseConfigured) throw new SupabaseNotConfiguredError();
  return createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components can't set cookies; src/proxy.ts refreshes the session.
        }
      },
    },
  });
}
