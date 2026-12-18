/**
 * AI cost policy: which model tier each task uses and how often each plan may
 * use it. Pure data + helpers so it can be unit-tested; enforcement lives in
 * client.ts (assertAIBudget), which counts ai_usage_logs over a rolling window.
 *
 * Target: AI spend stays under 50% of what we receive for a plan even when a
 * customer uses everything to the limit (Pro ₦5,000 / Business ₦15,000).
 * The Free plan never calls the AI (it uses the rule-based fallback).
 */
export type AIFeature = "analysis" | "conversation" | "insights" | "recommendations" | "responses" | "testimonials" | "transcription" | "staff_mentions";

/** fast = cheapest model (high-volume, simple work); standard = better model (text the owner or customer reads). */
export type ModelTier = "fast" | "standard";
export type Reasoning = "low" | "medium";

export const AI_TASKS: Record<Exclude<AIFeature, "transcription" | "staff_mentions">, { tier: ModelTier; reasoning: Reasoning; label: string }> = {
  analysis: { tier: "fast", reasoning: "low", label: "AI review analysis" },
  conversation: { tier: "fast", reasoning: "low", label: "AI follow-up questions" },
  responses: { tier: "standard", reasoning: "low", label: "suggested replies" },
  testimonials: { tier: "standard", reasoning: "low", label: "testimonial drafts" },
  insights: { tier: "standard", reasoning: "medium", label: "insights refresh" },
  recommendations: { tier: "standard", reasoning: "low", label: "AI recommendations" },
};

export type Window = "day" | "week" | "month";
export const WINDOW_DAYS: Record<Window, number> = { day: 1, week: 7, month: 30 };

export type PlanTier = "pro" | "business";
export interface Limit {
  max: number;
  window: Window;
}

/** Per-business limits, counted over a rolling window. */
export const AI_LIMITS: Record<AIFeature, Record<PlanTier, Limit>> = {
  // Bounded by the review allowance (300 / 1,000); the headroom covers re-analysis.
  analysis: { pro: { max: 350, window: "month" }, business: { max: 1150, window: "month" } },
  // Up to 2 follow-up questions per review.
  conversation: { pro: { max: 700, window: "month" }, business: { max: 2100, window: "month" } },
  responses: { pro: { max: 200, window: "month" }, business: { max: 500, window: "month" } },
  insights: { pro: { max: 1, window: "week" }, business: { max: 1, window: "week" } },
  recommendations: { pro: { max: 5, window: "week" }, business: { max: 5, window: "week" } },
  testimonials: { pro: { max: 1, window: "day" }, business: { max: 2, window: "day" } },
  // Voice notes are a Business feature.
  transcription: { pro: { max: 0, window: "month" }, business: { max: 300, window: "month" } },
  // Name matching only, no AI call: kept as an abuse guard.
  staff_mentions: { pro: { max: 2500, window: "day" }, business: { max: 2500, window: "day" } },
};

export function planTier(planCode: string | null | undefined): PlanTier {
  return planCode === "business" ? "business" : "pro";
}

export function limitFor(feature: AIFeature, planCode: string | null | undefined): Limit {
  return AI_LIMITS[feature][planTier(planCode)];
}

const PER: Record<Window, string> = { day: "a day", week: "a week", month: "every 30 days" };
const RESETS: Record<Window, string> = { day: "within 24 hours", week: "within 7 days", month: "within 30 days" };

export function limitMessage(feature: AIFeature, limit: Limit) {
  if (limit.max === 0) return "This AI feature isn't included in your plan.";
  const label = feature in AI_TASKS ? AI_TASKS[feature as keyof typeof AI_TASKS].label : "this AI feature";
  return `You've reached your plan's limit for ${label} (${limit.max} ${PER[limit.window]}). It frees up ${RESETS[limit.window]}.`;
}
