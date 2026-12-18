/**
 * Public (browser-safe) configuration only. Server secrets live in
 * src/lib/server-env.ts, which is guarded by "server-only".
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/**
 * The public address used in every link people share (feedback pages, QR
 * codes, share cards, referral and widget links, page metadata).
 * NEXT_PUBLIC_SITE_URL wins, except that a deployed site never hands out a
 * localhost address: on Vercel a missing or localhost value falls back to the
 * project's production domain. A *.vercel.app address is never handed out:
 * it is swapped for the brand domain, so QR codes and pasted links always
 * show reviewsty.com.
 */
export const CANONICAL_SITE_URL = "https://www.reviewsty.com";

export function resolveSiteUrl(env: Record<string, string | undefined>) {
  const configured = (env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured);
  const onVercel = Boolean(env.VERCEL || env.NEXT_PUBLIC_VERCEL_ENV);
  let url = configured;
  if (!configured || (isLocal && onVercel)) {
    const production = env.VERCEL_PROJECT_PRODUCTION_URL ?? env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;
    url = onVercel && production ? `https://${production.replace(/^https?:\/\//, "").replace(/\/+$/, "")}` : configured;
  }
  if (/^https?:\/\/[^/]+\.vercel\.app$/i.test(url)) return CANONICAL_SITE_URL;
  return url;
}

export const publicEnv = {
  supabaseUrl: url,
  supabaseKey: key,
  siteUrl: resolveSiteUrl({
    // Read one by one so Next.js can inline them at build time.
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_VERCEL_ENV: process.env.NEXT_PUBLIC_VERCEL_ENV,
    NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL,
    VERCEL: process.env.VERCEL,
    VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
  }),
};

export const isSupabaseConfigured = Boolean(url && key);

/** Public URL of a file in the brand-logos bucket. */
export function logoUrl(path: string | null | undefined) {
  if (!path || !url) return null;
  return `${url}/storage/v1/object/public/brand-logos/${path}`;
}
