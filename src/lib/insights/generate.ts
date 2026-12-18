/**
 * Business-wide insight + recommendation generation.
 *
 * Cost control: insights are generated on demand from an AGGREGATED batch of
 * already-analysed reviews (not after every submission). Evidence links are
 * verified and counted here, never by the model (see postprocess.ts).
 */
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isOpenAIConfigured } from "@/lib/server-env";
import { generateInsightsWithAI, generateRecommendationWithAI } from "@/lib/ai/services";
import { AIError } from "@/lib/ai/client";
import { processInsights, type ProcessedInsight } from "@/lib/ai/postprocess";
import { buildFallbackInsights, type AnalysedReviewRow } from "@/lib/ai/fallback-insights";
import { PLAYBOOKS, FALLBACK_MODEL } from "@/lib/ai/fallback";
import { sanitizeUntrusted } from "@/lib/ai/prompts";
import type { Workspace } from "@/lib/auth";
import type { BusinessInsight, Priority } from "@/types/db";

export { MIN_REVIEWS_FOR_INSIGHTS } from "@/lib/insights/constants";
import { MIN_REVIEWS_FOR_INSIGHTS } from "@/lib/insights/constants";

function businessContext(ws: Workspace) {
  return {
    name: ws.business.name,
    industry: ws.business.industry,
    businessType: ws.business.business_type,
    description: ws.business.description,
  };
}

export async function generateBusinessInsights(ws: Workspace) {
  const admin = createAdminClient();
  const advanced = ws.can("advanced_insights");
  const windowDays = advanced ? 365 : 180;
  const maxReviews = advanced ? 400 : 150;
  const since = new Date(Date.now() - windowDays * 86400000).toISOString();

  const { data: reviewRows, error } = await admin
    .from("reviews")
    .select("id, content, rating, sentiment, created_at, analysis:review_ai_analyses(categories, complaints, compliments)")
    .eq("business_id", ws.business.id)
    .eq("analysis_status", "done")
    .eq("is_archived", false)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(maxReviews);
  if (error) throw new Error("Could not load reviews");

  type Row = {
    id: string;
    content: string;
    rating: number | null;
    sentiment: string | null;
    created_at: string;
    analysis: { categories: AnalysedReviewRow["categories"]; complaints: string[]; compliments: string[] } | null;
  };
  const rows = ((reviewRows ?? []) as unknown as Row[]).filter((r) => r.content.trim() || r.rating);
  if (rows.length < MIN_REVIEWS_FOR_INSIGHTS) {
    return { error: `Insights need at least ${MIN_REVIEWS_FOR_INSIGHTS} analysed reviews. You have ${rows.length} so far.` } as const;
  }

  const { data: existingRows } = await admin
    .from("business_insights")
    .select("id, title, kind")
    .eq("business_id", ws.business.id)
    .in("status", ["open", "acknowledged"])
    .order("created_at", { ascending: false })
    .limit(30);
  const existing = (existingRows ?? []) as Pick<BusinessInsight, "id" | "title" | "kind">[];

  let processed: ProcessedInsight[];
  let provider: "openai" | "fallback" = "fallback";
  let model = FALLBACK_MODEL;
  let aiError: string | undefined;

  const useAI = isOpenAIConfigured;
  if (useAI) {
    const reviewsByRef = new Map<string, { id: string; text: string }>();
    const reviewInputs = rows.map((r, i) => {
      const ref = `R${i + 1}`;
      reviewsByRef.set(ref, { id: r.id, text: r.content });
      return { ref, date: r.created_at.slice(0, 10), rating: r.rating, sentiment: r.sentiment, text: sanitizeUntrusted(r.content, 700) };
    });
    const existingByRef = new Map(existing.map((e, i) => [`I${i + 1}`, { id: e.id, title: e.title }]));
    try {
      const res = await generateInsightsWithAI(ws.business.id, {
        business: businessContext(ws),
        reviews: reviewInputs,
        existing: existing.map((e, i) => ({ ref: `I${i + 1}`, title: e.title, kind: e.kind })),
        advanced,
      });
      processed = processInsights(res.output, reviewsByRef, existingByRef);
      provider = "openai";
      model = res.model;
    } catch (e) {
      // Over the plan's limit: keep the current insights rather than replacing them with rule-based ones.
      if (e instanceof AIError && e.code === "budget_exceeded") throw e;
      aiError = e instanceof Error ? e.message : "AI failed";
      processed = buildFallbackInsights(rows.filter((r) => r.analysis).map((r) => ({ id: r.id, content: r.content, ...r.analysis! })), existing);
    }
  } else {
    processed = buildFallbackInsights(rows.filter((r) => r.analysis).map((r) => ({ id: r.id, content: r.content, ...r.analysis! })), existing);
  }

  let created = 0;
  let updated = 0;
  for (const ins of processed) {
    const fields = {
      kind: ins.kind,
      scope: ins.scope,
      title: ins.title.slice(0, 200),
      explanation: ins.explanation,
      assumptions: ins.assumptions,
      suggested_next_step: ins.suggested_next_step,
      priority: ins.priority,
      category: ins.category,
      evidence_count: ins.evidence_count,
      provider,
      model,
      generated_at: new Date().toISOString(),
    };
    let insightId = ins.existingId;
    if (insightId) {
      const { error: upErr } = await admin.from("business_insights").update(fields as never).eq("id", insightId).eq("business_id", ws.business.id);
      if (upErr) continue;
      await admin.from("insight_reviews").delete().eq("insight_id", insightId);
      updated++;
    } else {
      const { data: ins2, error: insErr } = await admin
        .from("business_insights")
        .insert({ business_id: ws.business.id, ...fields } as never)
        .select("id")
        .single();
      if (insErr || !ins2) continue;
      insightId = (ins2 as { id: string }).id;
      created++;
    }
    const links = ins.reviewIds.map((rid) => ({
      insight_id: insightId,
      review_id: rid,
      business_id: ws.business.id,
      quote: ins.quotes.get(rid)?.slice(0, 600) ?? null,
    }));
    if (links.length) await admin.from("insight_reviews").insert(links as never);
  }

  return { created, updated, provider, aiError, analysed: rows.length } as const;
}

export async function generateRecommendation(ws: Workspace, insightId: string) {
  const admin = createAdminClient();
  const { data: insight } = await admin
    .from("business_insights")
    .select("*")
    .eq("id", insightId)
    .eq("business_id", ws.business.id)
    .maybeSingle();
  if (!insight) return { error: "Insight not found." } as const;
  const ins = insight as BusinessInsight;

  const { data: evidence } = await admin
    .from("insight_reviews")
    .select("quote, review:reviews(content)")
    .eq("insight_id", insightId)
    .limit(8);
  const quotes = ((evidence ?? []) as unknown as { quote: string | null; review: { content: string } | null }[])
    .map((e) => e.quote ?? e.review?.content?.slice(0, 300) ?? "")
    .filter(Boolean);

  let payload: {
    problem: string;
    why_it_matters: string;
    actions: unknown;
    resource_suggestions: unknown;
    success_metrics: unknown;
    priority: Priority;
    difficulty: string;
    provider: "openai" | "fallback";
    model: string;
  };
  let aiError: string | undefined;

  const playbook = () => {
    const pb = PLAYBOOKS[ins.category ?? "general"];
    return {
      problem: ins.title,
      why_it_matters: pb.why_it_matters,
      actions: pb.actions,
      resource_suggestions: pb.resource_suggestions,
      success_metrics: pb.success_metrics,
      priority: ins.priority,
      difficulty: pb.difficulty,
      provider: "fallback" as const,
      model: "playbook-v1",
    };
  };

  if (isOpenAIConfigured) {
    try {
      const res = await generateRecommendationWithAI(ws.business.id, {
        business: businessContext(ws),
        insight: { title: ins.title, kind: ins.kind, explanation: ins.explanation, evidenceCount: ins.evidence_count, scope: ins.scope },
        quotes,
      });
      const o = res.output;
      payload = {
        ...o,
        // The model cannot raise priority above what the evidence supports.
        priority: ins.scope === "observation" && o.priority === "high" ? "medium" : o.priority,
        provider: "openai",
        model: res.model,
      };
    } catch (e) {
      if (e instanceof AIError && e.code === "budget_exceeded") return { error: e.message } as const;
      aiError = e instanceof Error ? e.message : "AI failed";
      payload = playbook();
    }
  } else {
    payload = playbook();
  }

  const { data: rec, error } = await admin
    .from("improvement_recommendations")
    .upsert({ business_id: ws.business.id, insight_id: insightId, status: "new", ...payload } as never, { onConflict: "insight_id" })
    .select("id")
    .single();
  if (error || !rec) return { error: "Could not save the recommendation." } as const;
  return { id: (rec as { id: string }).id, provider: payload.provider, aiError } as const;
}
