"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireWorkspace } from "@/lib/auth";
import { checkFeature } from "@/lib/entitlements";
import { friendlyDbError, type ActionState } from "@/lib/action";
import { actionSchema, fieldErrors, planSchema, testimonialUpdateSchema } from "@/lib/validation";
import { polishTestimonialText } from "@/lib/ai/services";
import { AIError } from "@/lib/ai/client";
import { isOpenAIConfigured } from "@/lib/server-env";
import type { ImprovementRecommendation } from "@/types/db";

// ----------------------------------------------------------------- plans
export async function createPlanFromRecommendation(recommendationId: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkFeature(ws, "improvement_plans");
  if (denied) return denied;
  const supabase = await createClient();
  const { data } = await supabase
    .from("improvement_recommendations")
    .select("*, insight:business_insights(title)")
    .eq("id", recommendationId)
    .eq("business_id", ws.business.id)
    .maybeSingle();
  const rec = data as (ImprovementRecommendation & { insight: { title: string } | null }) | null;
  if (!rec) return { error: "Recommendation not found." };

  const today = new Date().toISOString().slice(0, 10);
  const target = new Date(Date.now() + (rec.difficulty === "easy" ? 14 : rec.difficulty === "moderate" ? 30 : 60) * 86400000).toISOString().slice(0, 10);
  const { data: plan, error } = await supabase
    .from("improvement_plans")
    .insert({
      business_id: ws.business.id,
      insight_id: rec.insight_id,
      recommendation_id: rec.id,
      title: (rec.insight?.title ?? rec.problem).slice(0, 160),
      problem: rec.problem.slice(0, 1000),
      description: rec.why_it_matters.slice(0, 3000),
      priority: rec.priority,
      start_date: today,
      target_date: target,
      status: "not_started",
    })
    .select("id")
    .single();
  if (error || !plan) return { error: friendlyDbError(error) };
  const actions = rec.actions.map((a, i) => ({
    plan_id: plan.id,
    business_id: ws.business.id,
    title: a.title.slice(0, 200),
    detail: a.detail.slice(0, 1000),
    position: i,
    source: "ai" as const,
  }));
  if (actions.length) await supabase.from("improvement_actions").insert(actions);
  await supabase.from("improvement_recommendations").update({ status: "planned" }).eq("id", rec.id);
  redirect(`/plans/${plan.id}?created=1`);
}

export async function createPlan(input: unknown): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkFeature(ws, "improvement_plans");
  if (denied) return denied;
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), error: "Please fix the highlighted fields." };
  const p = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("improvement_plans")
    .insert({ business_id: ws.business.id, ...p, assignee_name: p.assignee_name ?? null, start_date: p.start_date ?? null, target_date: p.target_date ?? null })
    .select("id")
    .single();
  if (error || !data) return { error: friendlyDbError(error) };
  redirect(`/plans/${data.id}?created=1`);
}

export async function updatePlan(id: string, input: unknown): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkFeature(ws, "improvement_plans");
  if (denied) return denied;
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), error: "Please fix the highlighted fields." };
  const p = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("improvement_plans")
    .update({ ...p, assignee_name: p.assignee_name ?? null, start_date: p.start_date ?? null, target_date: p.target_date ?? null })
    .eq("id", id)
    .eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath(`/plans/${id}`);
  return { ok: true, message: "Plan saved." };
}

export async function setPlanStatus(id: string, status: "not_started" | "in_progress" | "completed" | "cancelled"): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkFeature(ws, "improvement_plans");
  if (denied) return denied;
  const supabase = await createClient();
  const { error } = await supabase.from("improvement_plans").update({ status }).eq("id", id).eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath(`/plans/${id}`);
  return { ok: true, message: "Status updated." };
}

export async function deletePlan(id: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const supabase = await createClient();
  const { error } = await supabase.from("improvement_plans").delete().eq("id", id).eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  redirect("/plans?deleted=1");
}

export async function addPlanAction(planId: string, input: unknown): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkFeature(ws, "improvement_plans");
  if (denied) return denied;
  const parsed = actionSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { count } = await supabase.from("improvement_actions").select("id", { count: "exact", head: true }).eq("plan_id", planId);
  const { error } = await supabase
    .from("improvement_actions")
    .insert({ plan_id: planId, business_id: ws.business.id, title: parsed.data.title, detail: parsed.data.detail, position: count ?? 0, source: "custom" });
  if (error) return { error: friendlyDbError(error) };
  revalidatePath(`/plans/${planId}`);
  return { ok: true, message: "Task added." };
}

export async function toggleAction(actionId: string, done: boolean, planId: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkFeature(ws, "improvement_plans");
  if (denied) return denied;
  const supabase = await createClient();
  const { error } = await supabase.from("improvement_actions").update({ is_done: done }).eq("id", actionId).eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  // Move a not-started plan to in-progress when work begins.
  if (done) {
    await supabase.from("improvement_plans").update({ status: "in_progress" }).eq("id", planId).eq("status", "not_started");
  }
  revalidatePath(`/plans/${planId}`);
  return { ok: true };
}

export async function deleteAction(actionId: string, planId: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const supabase = await createClient();
  const { error } = await supabase.from("improvement_actions").delete().eq("id", actionId).eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath(`/plans/${planId}`);
  return { ok: true, message: "Task removed." };
}

// ----------------------------------------------------------------- learning
export async function saveResource(resourceId: string, planId?: string | null): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkFeature(ws, "learning");
  if (denied) return denied;
  const supabase = await createClient();
  const { error } = await supabase
    .from("saved_resources")
    .upsert({ business_id: ws.business.id, resource_id: resourceId, plan_id: planId ?? null, status: "saved" }, { onConflict: "business_id,resource_id" });
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/learn");
  return { ok: true, message: planId ? "Saved and linked to the plan." : "Saved to your list." };
}

export async function setResourceStatus(resourceId: string, status: "saved" | "completed"): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkFeature(ws, "learning");
  if (denied) return denied;
  const supabase = await createClient();
  const { data: existing } = await supabase.from("saved_resources").select("id").eq("business_id", ws.business.id).eq("resource_id", resourceId).maybeSingle();
  const { error } = existing
    ? await supabase.from("saved_resources").update({ status }).eq("id", existing.id)
    : await supabase.from("saved_resources").insert({ business_id: ws.business.id, resource_id: resourceId, status });
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/learn");
  return { ok: true, message: status === "completed" ? "Marked as completed." : "Marked as not completed." };
}

export async function linkResourceToPlan(resourceId: string, planId: string | null): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkFeature(ws, "learning");
  if (denied) return denied;
  return saveResource(resourceId, planId);
}

export async function unsaveResource(resourceId: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const supabase = await createClient();
  const { error } = await supabase.from("saved_resources").delete().eq("business_id", ws.business.id).eq("resource_id", resourceId);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/learn");
  return { ok: true, message: "Removed from your list." };
}

// ----------------------------------------------------------------- testimonials
export async function createTestimonial(reviewId: string, excerpt?: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkFeature(ws, "testimonials");
  if (denied) return denied;
  const supabase = await createClient();
  let text = excerpt?.trim() || "";
  if (!text) {
    // Default to the customer's longest written answer (without the question prompts).
    const { data: answers } = await supabase.from("review_answers").select("answer, question_kind").eq("review_id", reviewId).eq("business_id", ws.business.id);
    text = ((answers ?? []) as { answer: string; question_kind: string }[])
      .filter((a) => a.question_kind !== "yes_no")
      .map((a) => a.answer)
      .sort((x, y) => y.length - x.length)[0] ?? "";
  }
  // original_text is enforced in the DB to be the customer's real words (verbatim excerpt or full text).
  const { error } = await supabase
    .from("testimonials")
    .insert({ business_id: ws.business.id, review_id: reviewId, original_text: text, status: "draft" });
  if (error) return { error: error.code === "23505" ? "This review is already a testimonial candidate." : friendlyDbError(error) };
  revalidatePath("/reviews/testimonials");
  return { ok: true, message: "Added to testimonial candidates." };
}

export async function polishTestimonial(id: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkFeature(ws, "testimonials") ?? checkFeature(ws, "ai_responses");
  if (denied) return denied;
  if (!isOpenAIConfigured) return { error: "AI isn't configured on this server (OPENAI_API_KEY missing). You can edit the text yourself." };
  const supabase = await createClient();
  const { data } = await supabase.from("testimonials").select("id, original_text").eq("id", id).eq("business_id", ws.business.id).maybeSingle();
  if (!data) return { error: "Testimonial not found." };
  try {
    const res = await polishTestimonialText(ws.business.id, data.original_text as string);
    await createAdminClient().from("testimonials").update({ draft_text: res.polished } as never).eq("id", id).eq("business_id", ws.business.id);
    revalidatePath("/reviews/testimonials");
    return { ok: true, message: `AI draft ready (${res.changes || "light edits"}). Review it carefully before using it.` };
  } catch (e) {
    return { error: e instanceof AIError ? e.message : "Couldn't polish this testimonial." };
  }
}

export async function updateTestimonial(input: unknown): Promise<ActionState> {
  const ws = await requireWorkspace();
  const parsed = testimonialUpdateSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  const t = parsed.data;
  if (t.status === "approved" && !t.final_text?.trim()) return { error: "Add the final text before marking it approved." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("testimonials")
    .update({ final_text: t.final_text ?? null, attribution: t.attribution ?? null, status: t.status, approval_note: t.approval_note ?? null })
    .eq("id", t.id)
    .eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/reviews/testimonials");
  return { ok: true, message: "Testimonial saved." };
}

export async function deleteTestimonial(id: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const supabase = await createClient();
  const { error } = await supabase.from("testimonials").delete().eq("id", id).eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/reviews/testimonials");
  return { ok: true, message: "Removed." };
}
