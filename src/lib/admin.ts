/**
 * Platform administrators: a server-side allowlist (PLATFORM_ADMIN_EMAILS).
 * Being a business owner never makes someone a platform admin. Every /admin
 * page and action calls requirePlatformAdmin(); non-admins get a 404 so the
 * area isn't advertised. Data is read with the service role only after
 * this check, through service-only SQL functions.
 */
import "server-only";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { serverEnv } from "@/lib/server-env";

export function isPlatformAdminEmail(email: string | null | undefined) {
  if (!email) return false;
  return serverEnv.platformAdminEmails.includes(email.trim().toLowerCase());
}

export async function requirePlatformAdmin() {
  const user = await requireUser("/admin");
  // Email must be confirmed: an unconfirmed sign-up with an admin's address gets nothing.
  if (!user.email_confirmed_at || !isPlatformAdminEmail(user.email)) notFound();
  return user;
}
