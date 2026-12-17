import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp, visitorFingerprint } from "@/lib/request";
import { json, loadPublicCampaign } from "@/lib/public-campaign";
import { publicSubmissionSchema } from "@/lib/validation";
import { verifyTranscript } from "@/lib/ai/postprocess";
import { openerFor } from "@/lib/ai/prompts";
import { serverEnv } from "@/lib/server-env";
import { analyzeReview } from "@/lib/reviews/process";
import { formatDate, nextUsageReset } from "@/lib/format";
import { alertIfNeedsAttention } from "@/lib/push";
import type { PublicSubmission } from "@/lib/validation";
import { CONTACT_CONSENT_TEXT } from "@/lib/constants";

/**
 * Language, input method and (optional, consented) contact number. Written
 * by the server only; failures are logged and never lose the review itself.
 */
async function saveSubmissionDetails(reviewId: string, businessId: string, p: PublicSubmission) {
  const admin = createAdminClient();
  const details: Record<string, unknown> = {};
  if (p.language && p.language !== "en") details.language = p.language;
  if (p.input_method === "voice") details.input_method = "voice";
  if (p.contact) details.contact_requested = true;
  if (Object.keys(details).length) {
    const { error } = await admin.from("reviews").update(details as never).eq("id", reviewId);
    if (error) console.error("[submit] details not saved", error.message);
  }
  if (p.contact) {
    const { error } = await admin
      .from("review_contacts")
      .upsert({ review_id: reviewId, business_id: businessId, phone: p.contact.phone, consent_text: CONTACT_CONSENT_TEXT } as never, { onConflict: "review_id" });
    if (error) console.error("[submit] contact not saved", error.message);
  }
}

export const maxDuration = 60;

const MESSAGES: Record<string, { status: number; error: string }> = {
  CAMPAIGN_NOT_FOUND: { status: 404, error: "This feedback page doesn't exist." },
  CAMPAIGN_INACTIVE: { status: 409, error: "This feedback page isn't accepting responses right now." },
  RATE_LIMITED: { status: 429, error: "You've sent several responses recently. Please try again later." },
  DUPLICATE: { status: 409, error: "It looks like you've already sent this feedback. Thank you!" },
};

/**
 * Public review submission. Order of checks (all server-side):
 * IP rate limit -> schema validation -> honeypot -> transcript signature ->
 * submit_review() in Postgres (campaign active, allowance, spam/duplicate,
 * per-question validation, atomic usage increment + insert) -> AI after response.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/public/r/[slug]/submit">) {
  const { slug } = await ctx.params;
  if (!rateLimit(`submit:${await clientIp()}`, 10, 10 * 60_000).ok) return json({ error: MESSAGES.RATE_LIMITED.error }, 429);

  const parsed = publicSubmissionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Please check your answers and try again.", issues: parsed.error.issues.slice(0, 3).map((i) => i.path.join(".")) }, 400);
  const p = parsed.data;
  if (p.website) return json({ ok: true }); // honeypot: pretend success, save nothing

  const campaign = await loadPublicCampaign(slug).catch(() => null);
  if (!campaign) return json({ error: MESSAGES.CAMPAIGN_NOT_FOUND.error }, 404);

  if (p.mode === "conversation") {
    const msgs = p.conversation ?? [];
    if (!msgs.some((m) => m.role === "customer")) return json({ error: "Please tell us a little about your experience first." }, 400);
    if (!verifyTranscript(serverEnv.appSecret, slug, msgs, openerFor(campaign.business_name, p.language ?? "en"), p.conversation_sig)) {
      return json({ error: "This conversation couldn't be verified. Please use the form instead." }, 400);
    }
  }

  const { data, error } = await createAdminClient().rpc("submit_review", {
    p_slug: slug,
    p_payload: {
      submission_id: p.submission_id,
      mode: p.mode,
      customer_name: p.customer_name,
      rating: p.rating,
      answers: p.mode === "form" ? p.answers.filter((a) => a.answer.trim()) : [],
      conversation: p.mode === "conversation" ? p.conversation : undefined,
    },
    p_fingerprint: await visitorFingerprint(),
  } as never);

  if (error) {
    const code = (error.message ?? "").split(":")[0];
    if (code === "LIMIT_REACHED") {
      const resets = nextUsageReset();
      return json({ error: `${campaign.business_name} isn't accepting more feedback this month. Please try again after ${formatDate(resets)}.`, code }, 409);
    }
    if (code === "INVALID") {
      const detail = error.message.split(":")[1];
      const msg =
        detail === "rating_required" ? "Please choose a star rating." : detail === "required" ? "Please answer the required questions." : detail === "empty" ? "Please write a few words or choose a rating." : "Please check your answers and try again.";
      return json({ error: msg, code: detail }, 400);
    }
    const mapped = MESSAGES[code];
    if (mapped) return json({ error: mapped.error, code }, mapped.status);
    console.error("[submit] unexpected", error.message);
    return json({ error: "We couldn't save your feedback. Please try again." }, 500);
  }

  const result = data as { review_id: string; duplicate: boolean };
  if (p.share_consent) {
    // Only the customer can give this; members have no write access to the column.
    const { error: consentErr } = await createAdminClient()
      .from("reviews")
      .update({ share_consent: true, share_consent_at: new Date().toISOString() } as never)
      .eq("id", result.review_id)
      .eq("share_consent", false);
    if (consentErr) console.error("[submit] consent not saved", consentErr.message);
  }
  if (!result.duplicate) {
    await saveSubmissionDetails(result.review_id, campaign.business_id, p);
    after(async () => {
      try {
        await analyzeReview(result.review_id);
      } catch (e) {
        console.error("[submit] analysis failed", e instanceof Error ? e.message : e);
      }
      try {
        await alertIfNeedsAttention(result.review_id);
      } catch (e) {
        console.error("[submit] alert failed", e instanceof Error ? e.message : e);
      }
    });
  }
  return json({ ok: true });
}
