/**
 * Per-review analysis pipeline. Runs after a public submission (via after())
 * and on demand ("Analyse pending"). Uses OpenAI when the business's plan
 * includes AI analysis and OpenAI is configured; otherwise (or on AI failure)
 * stores the clearly-labelled keyword fallback so the review is never stuck.
 */
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isOpenAIConfigured } from "@/lib/server-env";
import { analyzeReviewWithAI } from "@/lib/ai/services";
import { fallbackAnalysis, FALLBACK_MODEL } from "@/lib/ai/fallback";
import type { Business, Entitlements, Review } from "@/types/db";
import type { ReviewAnalysisOutput } from "@/lib/ai/schemas";
import { extractStaffMentions, type StaffEntry } from "@/lib/staff";

export async function loadEntitlementsAsService(businessId: string) {
  const { data, error } = await createAdminClient().rpc("business_entitlements", { p_business: businessId } as never);
  if (error || !data) throw new Error("Could not load plan for business");
  return data as Entitlements;
}

async function knownTopics(businessId: string) {
  const { data } = await createAdminClient()
    .from("review_ai_analyses")
    .select("topics")
    .eq("business_id", businessId)
    .order("created_at", { ascending: false })
    .limit(60);
  const counts = new Map<string, number>();
  for (const row of (data ?? []) as { topics: { name: string }[] }[]) {
    for (const t of row.topics ?? []) counts.set(t.name, (counts.get(t.name) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n).slice(0, 40);
}

export type AnalysisOutcome = { provider: "openai" | "fallback"; aiError?: string };

export async function analyzeReview(reviewId: string, opts: { preferAI?: boolean } = {}): Promise<AnalysisOutcome> {
  const admin = createAdminClient();
  const { data: review } = await admin
    .from("reviews")
    // "*" so this keeps working whether or not the language column exists yet.
    .select("*")
    .eq("id", reviewId)
    .maybeSingle();
  if (!review) throw new Error("Review not found");
  const r = review as Pick<Review, "id" | "business_id" | "content" | "rating" | "language">;

  const [{ data: biz }, ent] = await Promise.all([
    admin.from("businesses").select("name, industry, business_type, description").eq("id", r.business_id).maybeSingle(),
    loadEntitlementsAsService(r.business_id),
  ]);
  const business = biz as unknown as Pick<Business, "name" | "industry" | "business_type" | "description">;

  let analysis: ReviewAnalysisOutput;
  let provider: "openai" | "fallback" = "fallback";
  let model = FALLBACK_MODEL;
  let aiError: string | undefined;

  const canAI = ent.features.includes("ai_analysis") && isOpenAIConfigured && opts.preferAI !== false;
  if (canAI) {
    try {
      const res = await analyzeReviewWithAI(r.business_id, {
        business: { name: business.name, industry: business.industry, businessType: business.business_type, description: business.description },
        content: r.content,
        rating: r.rating,
        knownTopics: await knownTopics(r.business_id),
        language: r.language,
      });
      analysis = res.analysis;
      if (!ent.features.includes("ai_summaries")) analysis.summary = "";
      provider = "openai";
      model = res.model;
    } catch (e) {
      aiError = e instanceof Error ? e.message : "AI failed";
      analysis = fallbackAnalysis(r.content, r.rating, r.language);
    }
  } else {
    analysis = fallbackAnalysis(r.content, r.rating, r.language);
  }

  const { error } = await admin.from("review_ai_analyses").upsert(
    {
      review_id: r.id,
      business_id: r.business_id,
      provider,
      model,
      sentiment: analysis.sentiment,
      confidence: analysis.confidence,
      summary: analysis.summary,
      topics: analysis.topics,
      compliments: analysis.compliments,
      complaints: analysis.complaints,
      experience_issues: analysis.experience_issues,
      opportunities: analysis.opportunities,
      categories: analysis.categories,
    } as never,
    { onConflict: "review_id" },
  );
  if (error) {
    await admin.from("reviews").update({ analysis_status: "failed" } as never).eq("id", r.id);
    throw new Error("Could not save analysis: " + error.message);
  }
  await admin.from("reviews").update({ sentiment: analysis.sentiment, analysis_status: "done" } as never).eq("id", r.id);
  if (ent.features.includes("staff_mentions")) {
    try {
      await saveStaffMentions(r);
    } catch (e) {
      console.error("[analysis] staff mentions skipped", e instanceof Error ? e.message : e);
    }
  }
  return { provider, aiError };
}

/** Records mentions of names the owner listed (see src/lib/staff.ts). Re-runnable. */
async function saveStaffMentions(r: Pick<Review, "id" | "business_id" | "content" | "rating">) {
  const admin = createAdminClient();
  const { data: staff, error } = await admin
    .from("staff_members")
    .select("id, name, aliases")
    .eq("business_id", r.business_id)
    .eq("is_active", true);
  if (error || !staff?.length) return;
  const mentions = extractStaffMentions(r.content, staff as StaffEntry[], r.rating);
  await admin.from("review_staff_mentions").delete().eq("review_id", r.id).eq("source", "match");
  if (!mentions.length) return;
  const { error: insErr } = await admin.from("review_staff_mentions").insert(
    mentions.map((m) => ({
      business_id: r.business_id,
      review_id: r.id,
      staff_member_id: m.staffId,
      name_mentioned: m.nameMentioned,
      sentiment: m.sentiment,
      quote: m.quote,
      source: "match",
    })) as never,
  );
  if (insErr) throw new Error(insErr.message);
}

/** Analyse up to `limit` pending (or fallback-only, if reanalyse) reviews for a business. */
export async function analyzePending(businessId: string, limit = 15) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("reviews")
    .select("id")
    .eq("business_id", businessId)
    .in("analysis_status", ["pending", "failed"])
    .order("created_at", { ascending: true })
    .limit(limit);
  let done = 0;
  let failed = 0;
  for (const row of (data ?? []) as { id: string }[]) {
    try {
      await analyzeReview(row.id);
      done++;
    } catch {
      failed++;
    }
  }
  return { done, failed, remaining: Math.max(0, (data?.length ?? 0) - done - failed) };
}
