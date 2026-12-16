/**
 * Zod schemas for every structured AI output. The same schema is sent to the
 * model as a strict JSON Schema AND used to validate the reply before saving.
 * (No .optional() — strict structured outputs need every key; use nullable.)
 */
import { z } from "zod";

export const sentimentEnum = z.enum(["positive", "neutral", "negative", "mixed"]);
export const categoryEnum = z.enum(["customer_service", "communication", "quality", "pricing_value", "delivery"]);
export const priorityEnum = z.enum(["high", "medium", "low"]);

const shortList = (max: number, len = 300) => z.array(z.string().max(len)).max(max);

// ----------------------------------------------------------------- per-review analysis
export const reviewAnalysisSchema = z.object({
  sentiment: sentimentEnum.describe("Overall sentiment. Use mixed when clear positives AND negatives are present."),
  confidence: z.enum(["low", "medium", "high"]).describe("How clearly the feedback supports the sentiment. Short or vague feedback = low."),
  summary: z.string().max(400).describe("One or two neutral sentences summarising ONLY what the customer said."),
  topics: z
    .array(
      z.object({
        name: z.string().max(40).describe("Short lowercase label, 1-3 words, e.g. 'delivery time', 'food quality', 'staff friendliness'."),
        sentiment: sentimentEnum,
      }),
    )
    .max(8),
  compliments: shortList(6).describe("What the customer praised, close to their own words. Empty if none."),
  complaints: shortList(6).describe("What the customer complained about, close to their own words. Empty if none."),
  experience_issues: shortList(6).describe("Specific friction points in the customer journey that were explicitly mentioned."),
  opportunities: shortList(4).describe("Improvement or growth opportunities directly suggested by the feedback. Empty if none."),
  categories: z
    .array(z.object({ category: categoryEnum, sentiment: sentimentEnum }))
    .max(5)
    .describe("Scorecard categories the feedback EXPLICITLY talks about, with sentiment for each. Omit categories not mentioned."),
});
export type ReviewAnalysisOutput = z.infer<typeof reviewAnalysisSchema>;

// ----------------------------------------------------------------- conversation
export const conversationReplySchema = z.object({
  reply: z.string().max(320).describe("Your next short message to the customer (one question, or a brief thank-you if done)."),
  done: z.boolean().describe("true when the customer has said enough or wants to finish."),
});
export type ConversationReply = z.infer<typeof conversationReplySchema>;

// ----------------------------------------------------------------- insights
export const insightsSchema = z.object({
  insights: z
    .array(
      z.object({
        existing_ref: z.string().nullable().describe("Ref (e.g. 'I2') of an EXISTING insight this updates, or null if new."),
        kind: z.enum(["problem", "opportunity", "strength"]),
        title: z.string().max(140).describe("Plain statement, e.g. 'Customers report late deliveries'."),
        explanation: z.string().max(900).describe("What the evidence shows, citing what customers said."),
        assumptions: z.string().max(500).describe("Anything inferred beyond what customers literally said. Empty string if none."),
        suggested_next_step: z.string().max(300),
        priority: priorityEnum,
        category: categoryEnum.nullable(),
        review_refs: z.array(z.string()).max(60).describe("Refs (e.g. 'R3') of EVERY review that supports this insight."),
        quotes: z
          .array(z.object({ ref: z.string(), quote: z.string().max(300).describe("Exact words copied from that review.") }))
          .max(5),
      }),
    )
    .max(10),
});
export type InsightsOutput = z.infer<typeof insightsSchema>;

// ----------------------------------------------------------------- recommendations
export const recommendationSchema = z.object({
  problem: z.string().max(500).describe("The problem in plain language."),
  why_it_matters: z
    .string()
    .max(700)
    .describe("Possible effect on satisfaction, retention, reputation or operations. No invented statistics or money figures."),
  actions: z
    .array(z.object({ title: z.string().max(120), detail: z.string().max(400) }))
    .min(3)
    .max(5)
    .describe("3-5 practical, low-cost actions a small business can take."),
  resource_suggestions: z
    .array(
      z.object({
        type: z.enum(["article", "book", "video", "course", "guide", "tutorial"]),
        topic: z.string().max(100).describe("Topic to learn about. NOT a specific title."),
        search_query: z.string().max(120).describe("A search query the owner can use to find material on the topic."),
        why: z.string().max(200),
      }),
    )
    .min(2)
    .max(6),
  success_metrics: z.array(z.string().max(160)).min(2).max(5),
  priority: priorityEnum,
  difficulty: z.enum(["easy", "moderate", "difficult"]),
});
export type RecommendationOutput = z.infer<typeof recommendationSchema>;

// ----------------------------------------------------------------- response drafts / testimonials
export const responseDraftSchema = z.object({
  response: z.string().min(1).max(1200),
});

export const testimonialPolishSchema = z.object({
  polished: z.string().min(1).max(1500),
  changes: z.string().max(300).describe("Short note on what was changed (spelling, length, ...)."),
});
