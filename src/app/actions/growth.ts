"use server";

/**
 * Server Actions for the growth features: Google review link, complaint
 * follow-up, browser alerts, staff names, website widget and the
 * getting-started checklist. Each checks role/plan here AND is enforced
 * again by RLS / column grants in Postgres.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireWorkspace } from "@/lib/auth";
import { checkFeature, checkManager } from "@/lib/entitlements";
import { friendlyDbError, type ActionState } from "@/lib/action";
import { isPushConfigured } from "@/lib/server-env";
import { googleUrlSchema } from "@/lib/validation";
import { sendToSubscriptions } from "@/lib/push";
import { extractStaffMentions, type StaffEntry } from "@/lib/staff";

export async function saveGoogleReviewUrl(input: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws);
  if (denied) return denied;
  const parsed = googleUrlSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid link." };
  const supabase = await createClient();
  const { error } = await supabase.from("businesses").update({ google_review_url: parsed.data } as never).eq("id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/", "layout");
  return { ok: true, message: parsed.data ? "Google review link saved. Every customer will see it after sending feedback." : "Google review link removed." };
}

// ----------------------------------------------------------------- complaints
const resolveSchema = z.object({ reviewId: z.uuid(), note: z.string().trim().max(2000).default("") });

export async function resolveComplaint(reviewId: string, note: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const parsed = resolveSchema.safeParse({ reviewId, note });
  if (!parsed.success) return { error: "Please check the note and try again." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reviews")
    .update({ attention_status: "resolved", resolution_note: parsed.data.note || null } as never)
    .eq("id", parsed.data.reviewId)
    .eq("business_id", ws.business.id)
    .select("id");
  if (error) return { error: friendlyDbError(error) };
  if (!data?.length) return { error: "Review not found." };
  revalidatePath("/dashboard");
  revalidatePath("/reviews", "layout");
  return { ok: true, message: "Marked as resolved." };
}

export async function reopenComplaint(reviewId: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  if (!z.uuid().safeParse(reviewId).success) return { error: "Review not found." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("reviews")
    .update({ attention_status: "open" } as never)
    .eq("id", reviewId)
    .eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/dashboard");
  revalidatePath("/reviews", "layout");
  return { ok: true, message: "Reopened." };
}

/** Starts follow-up on a review that wasn't flagged automatically. */
export async function flagForFollowUp(reviewId: string): Promise<ActionState> {
  return reopenComplaint(reviewId);
}

// ----------------------------------------------------------------- push alerts
const pushSchema = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
});

export async function savePushSubscription(input: unknown, userAgent: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  if (!isPushConfigured) return { error: "Browser alerts aren't set up on this server yet." };
  const parsed = pushSchema.safeParse(input);
  if (!parsed.success) return { error: "This browser returned an invalid subscription." };
  const admin = createAdminClient();
  const { count } = await admin.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", ws.userId);
  if ((count ?? 0) >= 10) return { error: "You have alerts on 10 devices already. Turn one off first." };
  // One row per browser endpoint: the latest signed-in user on that browser owns it.
  const { error } = await admin.from("push_subscriptions").upsert(
    {
      user_id: ws.userId,
      business_id: ws.business.id,
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
      user_agent: userAgent.slice(0, 300),
      notify_negative: true,
      failure_count: 0,
    } as never,
    { onConflict: "endpoint" },
  );
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/settings/alerts");
  return { ok: true, message: "Alerts are on for this device." };
}

export async function removePushSubscription(endpoint: string): Promise<ActionState> {
  await requireWorkspace();
  const supabase = await createClient();
  // RLS: users can only delete their own subscriptions.
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/settings/alerts");
  return { ok: true, message: "Alerts are off for this device." };
}

export async function removePushSubscriptionById(id: string): Promise<ActionState> {
  await requireWorkspace();
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("id", id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/settings/alerts");
  return { ok: true, message: "Device removed." };
}

export async function setPushPreference(id: string, notifyNegative: boolean): Promise<ActionState> {
  await requireWorkspace();
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").update({ notify_negative: notifyNegative } as never).eq("id", id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/settings/alerts");
  return { ok: true, message: notifyNegative ? "Alerts on." : "Alerts paused on that device." };
}

export async function sendTestAlert(): Promise<ActionState> {
  const ws = await requireWorkspace();
  if (!isPushConfigured) return { error: "Browser alerts aren't set up on this server yet." };
  const supabase = await createClient();
  const { data } = await supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth, failure_count").eq("user_id", ws.userId);
  if (!data?.length) return { error: "Turn on alerts on this device first." };
  const res = await sendToSubscriptions(data as never, { title: "Test alert", body: "Alerts are working on this device.", url: "/dashboard", tag: "test" });
  return res.sent ? { ok: true, message: `Test alert sent to ${res.sent} device${res.sent > 1 ? "s" : ""}.` } : { error: "The alert couldn't be delivered. Try turning alerts off and on again." };
}

// ----------------------------------------------------------------- staff names
const staffSchema = z.object({
  name: z.string().trim().min(2, "Use at least 2 letters.").max(60),
  aliases: z.array(z.string().trim().min(2).max(60)).max(5).default([]),
});

export async function addStaffMember(input: unknown): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws) ?? checkFeature(ws, "staff_mentions");
  if (denied) return denied;
  const parsed = staffSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the name." };
  const supabase = await createClient();
  const { error } = await supabase.from("staff_members").insert({ business_id: ws.business.id, name: parsed.data.name, aliases: parsed.data.aliases } as never);
  if (error) return { error: error.code === "23505" ? "That name is already on the list." : friendlyDbError(error) };
  revalidatePath("/settings/staff");
  return { ok: true, message: `${parsed.data.name} added.` };
}

export async function setStaffActive(id: string, active: boolean): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws);
  if (denied) return denied;
  const supabase = await createClient();
  const { error } = await supabase.from("staff_members").update({ is_active: active } as never).eq("id", id).eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/settings/staff");
  return { ok: true, message: active ? "Turned on." : "Turned off. Past mentions are kept." };
}

export async function removeStaffMember(id: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws);
  if (denied) return denied;
  const supabase = await createClient();
  const { error } = await supabase.from("staff_members").delete().eq("id", id).eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/settings/staff");
  return { ok: true, message: "Removed. Mentions stay on the reviews but are no longer linked." };
}

// ----------------------------------------------------------------- widget & checklist
export async function setWidgetEnabled(enabled: boolean): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws);
  if (denied) return denied;
  const supabase = await createClient();
  const { error } = await supabase.from("businesses").update({ widget_enabled: enabled } as never).eq("id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/settings/widget");
  return { ok: true, message: enabled ? "Widget turned on." : "Widget turned off. It disappears from your website straight away." };
}

const STEPS = ["link_copied", "poster_downloaded", "templates_copied"] as const;

export async function markOnboardingStep(step: (typeof STEPS)[number]): Promise<ActionState> {
  const ws = await requireWorkspace();
  if (!STEPS.includes(step)) return { error: "Unknown step" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_onboarding_step" as never, { p_business: ws.business.id, p_step: step } as never);
  if (error) return { error: friendlyDbError(error) };
  return { ok: true };
}

export async function dismissChecklist(dismiss: boolean): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws);
  if (denied) return denied;
  const supabase = await createClient();
  const { error } = await supabase
    .from("businesses")
    .update({ checklist_dismissed_at: dismiss ? new Date().toISOString() : null } as never)
    .eq("id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/dashboard");
  return { ok: true, message: dismiss ? "Checklist hidden. You can bring it back from Settings." : "Checklist is back on your dashboard." };
}

/** Looks for the listed names in the last 500 reviews (names only; nothing inferred). */
export async function rescanStaffMentions(): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws) ?? checkFeature(ws, "staff_mentions");
  if (denied) return denied;
  const admin = createAdminClient();
  const [{ data: staff }, { data: reviews }] = await Promise.all([
    admin.from("staff_members").select("id, name, aliases").eq("business_id", ws.business.id).eq("is_active", true),
    admin.from("reviews").select("id, content, rating").eq("business_id", ws.business.id).order("created_at", { ascending: false }).limit(500),
  ]);
  if (!staff?.length) return { error: "Add at least one name first." };
  const rows: Record<string, unknown>[] = [];
  for (const r of (reviews ?? []) as { id: string; content: string; rating: number | null }[]) {
    for (const m of extractStaffMentions(r.content, staff as StaffEntry[], r.rating)) {
      rows.push({ business_id: ws.business.id, review_id: r.id, staff_member_id: m.staffId, name_mentioned: m.nameMentioned, sentiment: m.sentiment, quote: m.quote, source: "match" });
    }
  }
  const ids = ((reviews ?? []) as { id: string }[]).map((r) => r.id);
  for (let i = 0; i < ids.length; i += 100) {
    await admin.from("review_staff_mentions").delete().eq("business_id", ws.business.id).eq("source", "match").in("review_id", ids.slice(i, i + 100));
  }
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await admin.from("review_staff_mentions").insert(rows.slice(i, i + 200) as never);
    if (error) return { error: friendlyDbError(error) };
  }
  revalidatePath("/analytics/staff");
  return { ok: true, message: `Checked ${ids.length} reviews and found ${rows.length} mention${rows.length === 1 ? "" : "s"}.` };
}
