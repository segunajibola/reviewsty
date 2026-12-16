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

export async function siteOrigin() {
  if (publicEnv.siteUrl) return publicEnv.siteUrl;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}
