import { test } from "node:test";
import assert from "node:assert/strict";
import { AI_LIMITS, AI_TASKS, WINDOW_DAYS, limitFor, limitMessage, planTier, type AIFeature, type PlanTier } from "@/lib/ai/cost-policy";

/**
 * Estimated cost per call in US dollars, from listed OpenAI prices (Dec 2026):
 * gpt-5.4-nano $0.20/$1.25 and gpt-5.4-mini $0.75/$4.50 per million tokens,
 * gpt-4o-mini-transcribe $0.003/minute. Update these if prices or prompts change.
 */
const COST_PER_CALL: Record<PlanTier, Record<AIFeature, number>> = {
  pro: { analysis: 0.0008, conversation: 0.0005, responses: 0.0025, testimonials: 0.003, insights: 0.038, recommendations: 0.009, transcription: 0.003, staff_mentions: 0 },
  // Business insights read up to 400 reviews instead of 150.
  business: { analysis: 0.0008, conversation: 0.0005, responses: 0.0025, testimonials: 0.003, insights: 0.078, recommendations: 0.009, transcription: 0.003, staff_mentions: 0 },
};
const NAIRA_PER_DOLLAR = 1500;
/** What we receive per month after Paystack's fee (1.5% + ₦100). */
const NET_REVENUE: Record<PlanTier, number> = { pro: 5000 * 0.985 - 100, business: 15000 * 0.985 - 100 };

function worstCaseMonthlyNaira(plan: PlanTier) {
  let usd = 0;
  for (const feature of Object.keys(AI_LIMITS) as AIFeature[]) {
    const { max, window } = AI_LIMITS[feature][plan];
    usd += max * (30 / WINDOW_DAYS[window]) * COST_PER_CALL[plan][feature];
  }
  return usd * NAIRA_PER_DOLLAR;
}

for (const plan of ["pro", "business"] as const) {
  test(`${plan}: a customer using every AI limit still leaves at least 50% profit`, () => {
    const cost = worstCaseMonthlyNaira(plan);
    assert.ok(cost <= NET_REVENUE[plan] * 0.5, `${plan} worst case ₦${Math.round(cost)} > 50% of ₦${NET_REVENUE[plan]}`);
  });
}

test("voice notes are Business-only and the expensive tasks are rate-limited weekly", () => {
  assert.equal(AI_LIMITS.transcription.pro.max, 0);
  assert.ok(AI_LIMITS.transcription.business.max > 0);
  assert.deepEqual(AI_LIMITS.insights.pro, { max: 1, window: "week" });
  assert.equal(AI_LIMITS.insights.business.window, "week");
});

test("high-volume tasks use the fast model; text people read uses the standard one", () => {
  assert.equal(AI_TASKS.analysis.tier, "fast");
  assert.equal(AI_TASKS.conversation.tier, "fast");
  assert.equal(AI_TASKS.responses.tier, "standard");
  assert.equal(AI_TASKS.testimonials.tier, "standard");
});

test("unknown or free plans get the stricter Pro limits", () => {
  assert.equal(planTier("business"), "business");
  assert.equal(planTier("pro"), "pro");
  assert.equal(planTier("free"), "pro");
  assert.equal(planTier(undefined), "pro");
  assert.equal(limitFor("responses", "business").max, 500);
});

test("limit messages are clear", () => {
  assert.match(limitMessage("insights", limitFor("insights", "pro")), /insights refresh \(1 a week\).*within 7 days/);
  assert.equal(limitMessage("transcription", limitFor("transcription", "pro")), "This AI feature isn't included in your plan.");
});
