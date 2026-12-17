/**
 * The ONLY place that talks to OpenAI. Provides:
 *   - strict JSON-schema structured output, validated again with Zod;
 *   - timeouts, retries with backoff on 429/5xx/timeouts, one corrective
 *     retry on invalid JSON, and a json_object fallback if a model rejects
 *     the strict schema;
 *   - token usage logging (ai_usage_logs) for cost tracking and rate limits.
 * API keys never leave the server.
 */
import "server-only";
import OpenAI, { APIConnectionTimeoutError, APIError, BadRequestError, RateLimitError } from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import type { z } from "zod";
import { serverEnv, isOpenAIConfigured } from "@/lib/server-env";
import { createAdminClient } from "@/lib/supabase/admin";

export type AIFeature = "analysis" | "conversation" | "insights" | "recommendations" | "responses" | "testimonials" | "transcription" | "staff_mentions";

export class AIError extends Error {
  constructor(
    message: string,
    public code: "not_configured" | "rate_limited" | "timeout" | "invalid_output" | "provider_error" | "budget_exceeded",
  ) {
    super(message);
  }
}

let client: OpenAI | undefined;
export function getClient() {
  if (!isOpenAIConfigured) throw new AIError("AI is not configured on this server.", "not_configured");
  client ??= new OpenAI({ apiKey: serverEnv.openaiApiKey, timeout: serverEnv.openaiTimeoutMs, maxRetries: 0 });
  return client;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function logUsage(row: {
  business_id: string | null;
  feature: AIFeature;
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  success: boolean;
  error_code?: string;
}) {
  try {
    await createAdminClient().from("ai_usage_logs").insert(row as never);
  } catch {
    // Logging must never break the user-facing action.
  }
}

export interface StructuredRequest<S extends z.ZodType> {
  feature: AIFeature;
  businessId: string | null;
  schema: S;
  schemaName: string;
  system: string;
  user: string;
  model?: string;
  maxTokens?: number;
}

export interface StructuredResult<T> {
  data: T;
  model: string;
  usage: { prompt: number; completion: number };
}

export async function runStructured<S extends z.ZodType>(req: StructuredRequest<S>): Promise<StructuredResult<z.infer<S>>> {
  const openai = getClient();
  const model = req.model ?? serverEnv.openaiModel;
  const usage = { prompt: 0, completion: 0 };
  let useStrictSchema = true;
  let correction: string | null = null;
  let lastError: unknown;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
        { role: "system", content: req.system + (useStrictSchema ? "" : "\nRespond with a single JSON object only.") },
        { role: "user", content: req.user },
      ];
      if (correction) messages.push({ role: "user", content: correction });

      const completion = await openai.chat.completions.create({
        model,
        messages,
        max_completion_tokens: req.maxTokens ?? 1500,
        response_format: useStrictSchema ? zodResponseFormat(req.schema as never, req.schemaName) : { type: "json_object" },
        ...(serverEnv.openaiReasoningEffort
          ? { reasoning_effort: serverEnv.openaiReasoningEffort as OpenAI.ReasoningEffort }
          : {}),
      });
      usage.prompt += completion.usage?.prompt_tokens ?? 0;
      usage.completion += completion.usage?.completion_tokens ?? 0;

      const choice = completion.choices[0];
      if (choice?.message?.refusal) throw new AIError("The AI declined this request.", "invalid_output");
      const raw = choice?.message?.content ?? "";
      let json: unknown;
      try {
        json = JSON.parse(raw);
      } catch {
        correction = "Your previous reply was not valid JSON. Reply again with ONLY the JSON object.";
        lastError = new AIError("AI returned invalid JSON.", "invalid_output");
        continue;
      }
      const parsed = req.schema.safeParse(json);
      if (!parsed.success) {
        correction =
          "Your previous reply did not match the required schema: " +
          parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") +
          ". Reply again with corrected JSON only.";
        lastError = new AIError("AI output failed validation.", "invalid_output");
        continue;
      }
      await logUsage({ business_id: req.businessId, feature: req.feature, model, prompt_tokens: usage.prompt, completion_tokens: usage.completion, success: true });
      return { data: parsed.data, model, usage };
    } catch (e) {
      lastError = e;
      if (e instanceof AIError) break;
      if (e instanceof BadRequestError && useStrictSchema && /schema|response_format|json/i.test(e.message)) {
        useStrictSchema = false; // model doesn't accept this strict schema: fall back to JSON mode
        continue;
      }
      const retryable =
        e instanceof RateLimitError ||
        e instanceof APIConnectionTimeoutError ||
        (e instanceof APIError && typeof e.status === "number" && e.status >= 500);
      if (!retryable || attempt === 2) break;
      await sleep(800 * 2 ** attempt + Math.random() * 300);
    }
  }

  const code =
    lastError instanceof AIError
      ? lastError.code
      : lastError instanceof RateLimitError
        ? "rate_limited"
        : lastError instanceof APIConnectionTimeoutError
          ? "timeout"
          : "provider_error";
  await logUsage({
    business_id: req.businessId,
    feature: req.feature,
    model,
    prompt_tokens: usage.prompt,
    completion_tokens: usage.completion,
    success: false,
    error_code: code,
  });
  if (lastError instanceof AIError) throw lastError;
  console.error(`[ai] ${req.feature} failed:`, lastError instanceof Error ? lastError.message : lastError);
  throw new AIError(
    code === "rate_limited" ? "The AI service is busy. Please try again in a minute." : "The AI service is unavailable right now. Please try again.",
    code,
  );
}

// ----------------------------------------------------------------- budgets
/**
 * Per-business AI rate limits (cost control), counted from ai_usage_logs.
 * Per-review analysis is already bounded by the monthly review allowance.
 */
const DAILY_LIMITS: Record<AIFeature, number> = {
  analysis: 2500,
  conversation: 1500,
  insights: 12,
  recommendations: 40,
  responses: 150,
  testimonials: 80,
  /** Voice notes: each is at most ~60 s, so this caps spend at roughly 200 minutes a day per business. */
  transcription: 200,
  staff_mentions: 2500,
};

export async function assertAIBudget(businessId: string, feature: AIFeature) {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count, error } = await createAdminClient()
    .from("ai_usage_logs")
    .select("id", { count: "exact", head: true })
    .eq("business_id", businessId)
    .eq("feature", feature)
    .gte("created_at", since);
  if (error) return; // fail open on a logging read error; provider limits still apply
  if ((count ?? 0) >= DAILY_LIMITS[feature]) {
    throw new AIError("You've reached today's limit for this AI feature. It resets within 24 hours.", "budget_exceeded");
  }
}
