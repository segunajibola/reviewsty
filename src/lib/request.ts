import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/lib/server-env";

export async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "0.0.0.0").trim();
}

/** Salted, non-reversible visitor id (IP + user agent). We never store raw IPs. */
export async function visitorFingerprint() {
  const h = await headers();
  const ip = await clientIp();
  const ua = h.get("user-agent") ?? "";
  return createHmac("sha256", serverEnv.appSecret || "dev-secret").update(`${ip}|${ua}`).digest("hex").slice(0, 40);
}

async function originFromRequest() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return { host, origin: `${proto}://${host}` };
}

/**
 * Public address for links people share: review/feedback pages, QR codes,
 * share cards and team invites. Always the production site when
 * NEXT_PUBLIC_SITE_URL is set, even when the link is created on a dev PC.
 */
export async function siteOrigin() {
  if (publicEnv.siteUrl) return publicEnv.siteUrl;
  return (await originFromRequest()).origin;
}

/**
 * Address the current visitor is using, for flows that must come back to the
 * same site: sign-up confirmation, password reset and payment callbacks
 * (their session cookies live there). Only the configured site or a local
 * dev address is trusted; any other Host header falls back to siteOrigin().
 */
export async function requestOrigin() {
  const { host, origin } = await originFromRequest();
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const configuredHost = publicEnv.siteUrl ? new URL(publicEnv.siteUrl).host : null;
  if (local || !configuredHost || host === configuredHost) return origin;
  return siteOrigin();
}
