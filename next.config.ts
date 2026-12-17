import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { auditEnv } from "./src/lib/env-audit";

const supabaseHost = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
  } catch {
    return undefined;
  }
})();

const nextConfig: NextConfig = {
  images: supabaseHost
    ? { remotePatterns: [{ protocol: "https", hostname: supabaseHost }] }
    : undefined,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      // Pages can only be framed by this site itself (PDF previews), except the review widget made for websites.
      { source: "/((?!embed/).*)", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] },
      { source: "/embed/:path*", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors *" }] },
      // Microphone only on public feedback pages (voice notes, always user-initiated).
      { source: "/((?!r/).*)", headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }] },
      { source: "/r/:path*", headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" }] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Content-Type", value: "application/javascript; charset=utf-8" }] },
    ];
  },
  // Font embedded in generated PDFs (posters, monthly report).
  outputFileTracingIncludes: { "/api/**": ["./src/assets/fonts/**"], "/reports/**": ["./src/assets/fonts/**"] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};


/**
 * Checks environment variable names before building (names only, never values).
 * On Vercel a misconfiguration fails the build with a clear message instead of
 * shipping a site that errors at runtime; elsewhere it only warns.
 */
export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) {
    const { errors, warnings } = auditEnv(process.env);
    for (const w of warnings) console.warn(`[env] warning: ${w}`);
    for (const e of errors) console.error(`[env] error: ${e}`);
    if (errors.length && process.env.VERCEL) {
      throw new Error(`Environment variables need fixing in Vercel (${errors.length} problem${errors.length > 1 ? "s" : ""} listed above).`);
    }
  }
  return nextConfig;
}
