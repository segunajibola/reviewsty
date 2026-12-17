/**
 * Reusable AI services. Each one builds its prompt (prompts.ts), calls the
 * model with a strict schema (client.ts) and post-processes the result
 * (postprocess.ts). Callers are responsible for plan checks.
 */
import "server-only";
import { serverEnv } from "@/lib/server-env";
import { runStructured, assertAIBudget } from "@/lib/ai/client";
import {
  analysisPrompt,
  conversationPrompt,
  insightsPrompt,
  recommendationPrompt,
  responsePrompt,
  testimonialPrompt,
  type BusinessContext,
  type InsightReviewInput,
  type RESPONSE_TONES,
} from "@/lib/ai/prompts";
import {
  conversationReplySchema,
  insightsSchema,
  recommendationSchema,
  responseDraftSchema,
  reviewAnalysisSchema,
  testimonialPolishSchema,
} from "@/lib/ai/schemas";
import { cleanAnalysis, polishLooksFaithful } from "@/lib/ai/postprocess";
import { AIError } from "@/lib/ai/client";
import type { ConversationMessage, LanguageCode } from "@/types/db";

export async function analyzeReviewWithAI(
  businessId: string,
  input: { business: BusinessContext; content: string; rating: number | null; knownTopics: string[]; language?: LanguageCode },
) {
  await assertAIBudget(businessId, "analysis");
  const { system, user } = analysisPrompt(input);
  const res = await runStructured({
    feature: "analysis",
    businessId,
    schema: reviewAnalysisSchema,
    schemaName: "review_analysis",
    system,
    user,
    maxTokens: 1200,
  });
  return { analysis: cleanAnalysis(res.data), model: res.model };
}

export async function nextConversationTurn(
  businessId: string,
  input: { business: BusinessContext; campaignQuestions: string[]; rating: number | null; messages: ConversationMessage[]; followUpsAsked: number; language?: LanguageCode },
) {
  await assertAIBudget(businessId, "conversation");
  const { system, user } = conversationPrompt(input);
  const res = await runStructured({
    feature: "conversation",
    businessId,
    schema: conversationReplySchema,
    schemaName: "conversation_reply",
    system,
    user,
    maxTokens: 400,
  });
  return res.data;
}

export async function generateInsightsWithAI(
  businessId: string,
  input: { business: BusinessContext; reviews: InsightReviewInput[]; existing: { ref: string; title: string; kind: string }[]; advanced: boolean },
) {
  await assertAIBudget(businessId, "insights");
  const { system, user } = insightsPrompt(input);
  const res = await runStructured({
    feature: "insights",
    businessId,
    schema: insightsSchema,
    schemaName: "business_insights",
    system,
    user,
    model: input.advanced ? serverEnv.openaiModelAdvanced : serverEnv.openaiModel,
    maxTokens: 6000,
  });
  return { output: res.data, model: res.model };
}

export async function generateRecommendationWithAI(
  businessId: string,
  input: Parameters<typeof recommendationPrompt>[0],
) {
  await assertAIBudget(businessId, "recommendations");
  const { system, user } = recommendationPrompt(input);
  const res = await runStructured({
    feature: "recommendations",
    businessId,
    schema: recommendationSchema,
    schemaName: "improvement_recommendation",
    system,
    user,
    maxTokens: 2500,
  });
  return { output: res.data, model: res.model };
}

export async function draftReviewResponse(
  businessId: string,
  input: { business: BusinessContext; content: string; rating: number | null; customerName: string | null; tone: keyof typeof RESPONSE_TONES },
) {
  await assertAIBudget(businessId, "responses");
  const { system, user } = responsePrompt(input);
  const res = await runStructured({
    feature: "responses",
    businessId,
    schema: responseDraftSchema,
    schemaName: "review_response",
    system,
    user,
    maxTokens: 700,
  });
  return res.data.response.trim();
}

export async function polishTestimonialText(businessId: string, original: string) {
  await assertAIBudget(businessId, "testimonials");
  const { system, user } = testimonialPrompt(original);
  const res = await runStructured({
    feature: "testimonials",
    businessId,
    schema: testimonialPolishSchema,
    schemaName: "testimonial_polish",
    system,
    user,
    maxTokens: 800,
  });
  if (!polishLooksFaithful(original, res.data.polished)) {
    throw new AIError("The AI draft changed the feedback too much, so it was discarded. Try again or edit manually.", "invalid_output");
  }
  return res.data;
}
