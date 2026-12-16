import { test } from "node:test";
import assert from "node:assert/strict";
import { fallbackAnalysis, PLAYBOOKS, sentencePolarity } from "@/lib/ai/fallback";
import { buildFallbackInsights, type AnalysedReviewRow } from "@/lib/ai/fallback-insights";
import { recommendationSchema } from "@/lib/ai/schemas";

test("sentencePolarity handles simple negation", () => {
  assert.ok(sentencePolarity("The staff were friendly and helpful.") > 0);
  assert.ok(sentencePolarity("The delivery was late and the food was cold.") < 0);
  assert.ok(sentencePolarity("The staff were not friendly.") < 0);
});

test("fallbackAnalysis: positive, negative and mixed reviews", () => {
  const pos = fallbackAnalysis("Excellent service, the staff were friendly.", 5);
  assert.equal(pos.sentiment, "positive");
  assert.equal(pos.confidence, "low", "rule-based results are always low confidence");
  assert.equal(pos.summary, "", "fallback never invents a summary");
  const neg = fallbackAnalysis("Delivery was very late. The packaging was damaged.", 1);
  assert.equal(neg.sentiment, "negative");
  assert.ok(neg.categories.some((c) => c.category === "delivery" && c.sentiment === "negative"));
  assert.ok(neg.complaints.length > 0);
  const empty = fallbackAnalysis("", null);
  assert.equal(empty.sentiment, "neutral");
});

test("fallbackAnalysis ignores question prompts stored with answers", () => {
  const r = fallbackAnalysis("What did you like most?\nNothing really.", null);
  assert.ok(!r.compliments.some((c) => c.includes("like most")));
});

const row = (id: string, cat: "delivery" | "quality", sentiment: string, content: string, complaint?: string): AnalysedReviewRow => ({
  id, content, categories: [{ category: cat, sentiment }], complaints: complaint ? [complaint] : [], compliments: [],
});

test("buildFallbackInsights: one review is a low-priority observation, counts are real", () => {
  const out = buildFallbackInsights([row("1", "delivery", "negative", "My order came late", "My order came late")], []);
  assert.equal(out.length, 1);
  assert.equal(out[0].scope, "observation");
  assert.equal(out[0].evidence_count, 1);
  assert.equal(out[0].priority, "low");
  assert.match(out[0].explanation, /not yet a trend/);
  assert.equal(out[0].quotes.get("1"), "My order came late");
});

test("buildFallbackInsights: trends need 3+ reviews; strengths need 3+", () => {
  const rows = [1, 2, 3, 4, 5].map((i) => row(String(i), "delivery", "negative", "late"));
  rows.push(row("q1", "quality", "positive", "great"), row("q2", "quality", "positive", "great"));
  const out = buildFallbackInsights(rows, [{ id: "ex", title: "x" }]);
  assert.equal(out.length, 1, "two positive reviews are not a strength yet");
  assert.equal(out[0].scope, "trend");
  assert.equal(out[0].evidence_count, 5);
  assert.equal(out[0].priority, "high");
});

test("every playbook satisfies the recommendation schema (3-5 actions)", () => {
  for (const [key, p] of Object.entries(PLAYBOOKS)) {
    const parsed = recommendationSchema.safeParse({ ...p, problem: "x", priority: "medium" });
    assert.ok(parsed.success, `${key}: ${parsed.success ? "" : parsed.error.message}`);
    for (const s of p.resource_suggestions) assert.ok(!/https?:\/\//.test(s.search_query), "suggestions are search topics, not URLs");
  }
});
