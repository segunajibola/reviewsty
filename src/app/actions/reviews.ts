"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/auth";
import { checkFeature, checkManager } from "@/lib/entitlements";
import { friendlyDbError, type ActionState } from "@/lib/action";
import { responseSaveSchema, responseToneSchema } from "@/lib/validation";
import { analyzePending, analyzeReview } from "@/lib/reviews/process";
import { draftReviewResponse } from "@/lib/ai/services";
import { AIError } from "@/lib/ai/client";
import { isOpenAIConfigured, isServiceRoleConfigured } from "@/lib/server-env";
import { generateBusinessInsights, generateRecommendation } from "@/lib/insights/generate";

function serverNotReady(): ActionState<never> | null {
  return isServiceRoleConfigured ? null : { error: "The server isn't fully configured (SUPABASE_SERVICE_ROLE_KEY missing)." };
}

async function ownsReview(businessId: string, reviewId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("reviews").select("id, content, rating, customer_name").eq("id", reviewId).eq("business_id", businessId).maybeSingle();
  return data as { id: string; content: string; rating: number | null; customer_name: string | null } | null;
}

// ----------------------------------------------------------------- analysis
export async function analyzePendingReviews(): Promise<ActionState> {
  const ws = await requireWorkspace();
  const notReady = serverNotReady();
  if (notReady) return notReady;
  const res = await analyzePending(ws.business.id, 15);
  revalidatePath("/reviews");
  if (!res.done && !res.failed) return { ok: true, message: "Everything is already analysed." };
  return {
    ok: true,
    message: `Analysed ${res.done} review${res.done === 1 ? "" : "s"}${res.failed ? ` (${res.failed} failed — try again)` : ""}.`,
  };
}

export async function reanalyzeReview(reviewId: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const notReady = serverNotReady();
  if (notReady) return notReady;
  const denied = checkFeature(ws, "ai_analysis");
  if (denied) return denied;
  if (!isOpenAIConfigured) return { error: "AI isn't configured on this server (OPENAI_API_KEY missing). Basic analysis is shown instead." };
  if (!(await ownsReview(ws.business.id, reviewId))) return { error: "Review not found." };
  try {
    const out = await analyzeReview(reviewId);
    revalidatePath(`/reviews/${reviewId}`);
    if (out.provider === "fallback") return { error: `AI analysis failed (${out.aiError ?? "unknown error"}). Basic analysis was saved instead.` };
    return { ok: true, message: "Review analysed with AI." };
  } catch {
    return { error: "Couldn't analyse this review. Please try again." };
  }
}

// ----------------------------------------------------------------- responses
export async function generateReplyDraft(reviewId: string, tone: string): Promise<ActionState<{ text: string }>> {
  const ws = await requireWorkspace();
  const denied = checkFeature(ws, "ai_responses") ?? serverNotReady();
  if (denied) return denied;
  const t = responseToneSchema.safeParse(tone);
  if (!t.success) return { error: "Choose a tone." };
  if (!isOpenAIConfigured) return { error: "AI isn't configured on this server (OPENAI_API_KEY missing). You can still write a reply yourself." };
  const review = await ownsReview(ws.business.id, reviewId);
  if (!review) return { error: "Review not found." };
  if (!review.content.trim()) return { error: "This review has no written feedback to reply to." };
  try {
    const text = await draftReviewResponse(ws.business.id, {
      business: { name: ws.business.name, industry: ws.business.industry, businessType: ws.business.business_type, description: ws.business.description },
      content: review.content,
      rating: review.rating,
      customerName: review.customer_name,
      tone: t.data,
    });
    return { ok: true, data: { text } };
  } catch (e) {
    return { error: e instanceof AIError ? e.message : "Couldn't generate a draft. Please try again." };
  }
}

export async function saveReply(input: unknown): Promise<ActionState> {
  const ws = await requireWorkspace();
  const parsed = responseSaveSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid response." };
  const supabase = await createClient();
  const { error } = await supabase.from("review_responses").insert({ ...parsed.data, business_id: ws.business.id });
  if (error) return { error: friendlyDbError(error) };
  revalidatePath(`/reviews/${parsed.data.review_id}`);
  return { ok: true, message: "Response saved. Copy it to send it through your own channel." };
}

export async function deleteReply(id: string, reviewId: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const supabase = await createClient();
  const { error } = await supabase.from("review_responses").delete().eq("id", id).eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath(`/reviews/${reviewId}`);
  return { ok: true, message: "Response deleted." };
}

// ----------------------------------------------------------------- review housekeeping
export async function updateReviewNote(reviewId: string, note: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const supabase = await createClient();
  const { error } = await supabase
    .from("reviews")
    .update({ internal_note: note.trim().slice(0, 2000) || null })
    .eq("id", reviewId)
    .eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  return { ok: true, message: "Note saved." };
}

export async function setReviewArchived(reviewId: string, archived: boolean): Promise<ActionState> {
  const ws = await requireWorkspace();
  const supabase = await createClient();
  const { error } = await supabase.from("reviews").update({ is_archived: archived }).eq("id", reviewId).eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  return { ok: true, message: archived ? "Review archived. It's hidden from insights but still counted in analytics." : "Review restored." };
}

export async function deleteReview(reviewId: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws);
  if (denied) return denied;
  const supabase = await createClient();
  const { data, error } = await supabase.from("reviews").delete().eq("id", reviewId).eq("business_id", ws.business.id).select("id");
  if (error) return { error: friendlyDbError(error) };
  if (!data?.length) return { error: "Review not found." };
  redirect("/reviews?deleted=1");
}

// ----------------------------------------------------------------- insights & recommendations
export async function generateInsights(): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkFeature(ws, "insights") ?? serverNotReady();
  if (denied) return denied;
  // Make sure recent reviews are analysed first (bounded batch).
  await analyzePending(ws.business.id, 25);
  try {
    const res = await generateBusinessInsights(ws);
    if ("error" in res) return { error: res.error };
    revalidatePath("/insights");
    const parts = [`${res.created} new`, `${res.updated} updated`].join(", ");
    const via = res.provider === "openai" ? "" : res.aiError ? ` AI failed (${res.aiError}); rule-based insights were used.` : " (rule-based: AI not configured)";
    return { ok: true, message: `Insights refreshed from ${res.analysed} reviews: ${parts}.${via}` };
  } catch (e) {
    return { error: e instanceof AIError ? e.message : "Couldn't generate insights. Please try again." };
  }
}

export async function setInsightStatus(id: string, status: "open" | "acknowledged" | "resolved" | "dismissed"): Promise<ActionState> {
  const ws = await requireWorkspace();
  if (!["open", "acknowledged", "resolved", "dismissed"].includes(status)) return { error: "Invalid status." };
  const supabase = await createClient();
  const { error } = await supabase.from("business_insights").update({ status }).eq("id", id).eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/insights");
  return { ok: true, message: "Insight updated." };
}

export async function generateRecommendationForInsight(insightId: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkFeature(ws, "recommendations") ?? serverNotReady();
  if (denied) return denied;
  try {
    const res = await generateRecommendation(ws, insightId);
    if ("error" in res) return { error: res.error };
    revalidatePath(`/insights/${insightId}`);
    return {
      ok: true,
      message:
        res.provider === "openai"
          ? "Recommendation ready."
          : res.aiError
            ? `AI failed (${res.aiError}). A standard playbook was used instead.`
            : "Recommendation created from a standard playbook (AI not configured).",
    };
  } catch (e) {
    return { error: e instanceof AIError ? e.message : "Couldn't generate a recommendation. Please try again." };
  }
}

export async function setRecommendationStatus(id: string, status: "new" | "planned" | "dismissed", insightId: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  if (!["new", "planned", "dismissed"].includes(status)) return { error: "Invalid status." };
  const supabase = await createClient();
  const { error } = await supabase.from("improvement_recommendations").update({ status }).eq("id", id).eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath(`/insights/${insightId}`);
  return { ok: true, message: "Recommendation updated." };
}
