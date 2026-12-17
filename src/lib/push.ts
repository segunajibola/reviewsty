/**
 * Browser push alerts for feedback that needs attention.
 *
 * - Only sent when VAPID keys are configured (see .env.example).
 * - Each review alerts at most once: reviews.alerted_at is claimed atomically.
 * - Subscriptions the push service reports as gone (404/410) are deleted;
 *   other failures are counted and the subscription is dropped after 5.
 * - The dashboard "Needs attention" list works without any of this.
 */
import "server-only";
import * as webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPushConfigured, serverEnv } from "@/lib/server-env";
import { publicEnv } from "@/lib/env";

let configured = false;
function setup() {
  if (!isPushConfigured) return false;
  if (!configured) {
    webpush.setVapidDetails(serverEnv.vapidSubject, serverEnv.vapidPublicKey, serverEnv.vapidPrivateKey);
    configured = true;
  }
  return true;
}

type Sub = { id: string; endpoint: string; p256dh: string; auth: string; failure_count: number };

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

export async function sendToSubscriptions(subs: Sub[], payload: PushPayload) {
  if (!setup() || !subs.length) return { sent: 0, removed: 0 };
  const admin = createAdminClient();
  let sent = 0;
  let removed = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), {
          TTL: 60 * 60 * 24,
          urgency: "high",
        });
        sent++;
        await admin.from("push_subscriptions").update({ failure_count: 0, last_success_at: new Date().toISOString() } as never).eq("id", s.id);
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode ?? 0;
        if (status === 404 || status === 410 || s.failure_count >= 4) {
          await admin.from("push_subscriptions").delete().eq("id", s.id);
          removed++;
        } else {
          await admin.from("push_subscriptions").update({ failure_count: s.failure_count + 1 } as never).eq("id", s.id);
        }
        console.error("[push] send failed", status || (e instanceof Error ? e.message : e));
      }
    }),
  );
  return { sent, removed };
}

/**
 * Called after a review is saved and analysed. Sends one alert per review to
 * team members who opted in, if (and only if) the review needs attention.
 * Safe to call more than once.
 */
export async function alertIfNeedsAttention(reviewId: string) {
  if (!isPushConfigured) return { sent: 0, skipped: "not_configured" as const };
  const admin = createAdminClient();
  // Claim the alert first so parallel calls never send twice.
  const { data: claimed, error } = await admin
    .from("reviews")
    .update({ alerted_at: new Date().toISOString() } as never)
    .eq("id", reviewId)
    .eq("attention_status", "open")
    .is("alerted_at", null)
    .select("id, business_id, rating, attention_reason")
    .maybeSingle();
  if (error || !claimed) return { sent: 0, skipped: "not_needed" as const };
  const review = claimed as { id: string; business_id: string; rating: number | null; attention_reason: string | null };

  const [{ data: biz }, { data: subs }, { data: members }] = await Promise.all([
    admin.from("businesses").select("name").eq("id", review.business_id).maybeSingle(),
    admin
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth, failure_count")
      .eq("business_id", review.business_id)
      .eq("notify_negative", true),
    admin.from("business_members").select("user_id").eq("business_id", review.business_id),
  ]);
  const name = (biz as { name: string } | null)?.name ?? "Your business";
  // Only people who are still on the team: a removed member's devices get nothing.
  const current = new Set(((members ?? []) as { user_id: string }[]).map((m) => m.user_id));
  const recipients = ((subs ?? []) as (Sub & { user_id: string })[]).filter((s) => current.has(s.user_id));
  // No customer words in the notification: lock screens are public.
  const body = review.rating ? `New ${review.rating}-star feedback needs attention.` : "New feedback needs attention.";
  return sendToSubscriptions(recipients, {
    title: `${name}: feedback needs attention`,
    body,
    url: `${publicEnv.siteUrl}/reviews/${review.id}`,
    tag: `review-${review.id}`,
  });
}
