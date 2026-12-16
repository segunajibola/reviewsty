/**
 * Public (browser-safe) configuration only. Server secrets live in
 * src/lib/server-env.ts, which is guarded by "server-only".
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const publicEnv = {
  supabaseUrl: url,
  supabaseKey: key,
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, ""),
};

export const isSupabaseConfigured = Boolean(url && key);

/** Public URL of a file in the brand-logos bucket. */
export function logoUrl(path: string | null | undefined) {
  if (!path || !url) return null;
  return `${url}/storage/v1/object/public/brand-logos/${path}`;
}
