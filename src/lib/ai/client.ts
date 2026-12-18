/**
 * The ONLY place that talks to OpenAI. Provides:
 *   - strict JSON-schema structured output, validated again with Zod;
 *   - timeouts, retries with backoff on 429/5xx/timeouts, one corrective
 *     retry on invalid JSON, and a json_object fallback if a model rejects
 *     the strict schema;
 *   - per-task model tier and reasoning effort (cost-policy.ts);
 *   - prompt caching: a stable prompt_cache_key per task, and cached tokens logged;
 *   - token usage logging (ai_usage_logs) for cost tracking and per-plan limits.
 * API keys never leave the server.
 */
import "server-only";
import OpenAI, { APIConnectionTimeoutError, APIError, BadRequestError, RateLimitError } from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import type { z } from "zod";
import { serverEnv, isOpenAIConfigured } from "@/lib/server-env";
import { createAdminClient } from "@/lib/supabase/admin";
import { AI_TASKS, WINDOW_DAYS, limitFor, limitMessage, type AIFeature } from "@/lib/ai/cost-policy";

export type { AIFeature };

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
  /** Prompt tokens served from OpenAI's prompt cache (billed at about 10% of the normal rate). */
  cached_tokens?: number;
  success: boolean;
  error_code?: string;
}) {
  try {
    const admin = createAdminClient();
    const { error } = await admin.from("ai_usage_logs").insert(row as never);
    if (error && row.cached_tokens !== undefined) {
      // Database not yet migrated (no cached_tokens column): keep the row, which the limits depend on.
      const { cached_tokens: _drop, ...rest } = row;
      void _drop;
      await admin.from("ai_usage_logs").insert(rest as never);
    }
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
  /** Override the model chosen from the task's tier. */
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
  const task = AI_TASKS[req.feature as keyof typeof AI_TASKS];
  const model = req.model ?? (task?.tier === "fast" ? serverEnv.openaiModelFast : serverEnv.openaiModel);
  const reasoning = serverEnv.openaiReasoningEffort || task?.reasoning || "";
  const usage = { prompt: 0, completion: 0, cached: 0 };
  let useStrictSchema = true;
  // Some models or OpenAI-compatible providers reject these; drop them once if so.
  let sendReasoning = Boolean(reasoning);
  let sendCacheKey = true;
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
        ...(sendReasoning ? { reasoning_effort: reasoning as OpenAI.ReasoningEffort } : {}),
        // Same key for every call of a task, so requests sharing the fixed instructions reuse OpenAI's prompt cache.
        ...(sendCacheKey ? { prompt_cache_key: `reviewsty-${req.feature}-v1` } : {}),
      });
      usage.prompt += completion.usage?.prompt_tokens ?? 0;
      usage.completion += completion.usage?.completion_tokens ?? 0;
      usage.cached += completion.usage?.prompt_tokens_details?.cached_tokens ?? 0;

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
      await logUsage({ business_id: req.businessId, feature: req.feature, model, prompt_tokens: usage.prompt, completion_tokens: usage.completion, cached_tokens: usage.cached, success: true });
      return { data: parsed.data, model, usage: { prompt: usage.prompt, completion: usage.completion } };
    } catch (e) {
      lastError = e;
      if (e instanceof AIError) break;
      if (e instanceof BadRequestError && sendReasoning && /reasoning/i.test(e.message)) {
        sendReasoning = false;
        continue;
      }
      if (e instanceof BadRequestError && sendCacheKey && /prompt_cache_key/i.test(e.message)) {
        sendCacheKey = false;
        continue;
      }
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
    cached_tokens: usage.cached,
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
 * Per-plan AI limits (cost-policy.ts), counted from ai_usage_logs over a
 * rolling window. Calls that failed before using any tokens don't count.
 */
export async function assertAIBudget(businessId: string, feature: AIFeature) {
  const admin = createAdminClient();
  const { data: ent } = await admin.rpc("business_entitlements", { p_business: businessId } as never);
  const limit = limitFor(feature, (ent as { plan_code?: string } | null)?.plan_code);
  if (limit.max <= 0) throw new AIError(limitMessage(feature, limit), "budget_exceeded");

  const since = new Date(Date.now() - WINDOW_DAYS[limit.window] * 24 * 3600 * 1000).toISOString();
  const { count, error } = await admin
    .from("ai_usage_logs")
    .select("id", { count: "exact", head: true })
    .eq("business_id", businessId)
    .eq("feature", feature)
    .or("success.eq.true,prompt_tokens.gt.0")
    .gte("created_at", since);
  if (error) return; // fail open on a logging read error; provider limits still apply
  if ((count ?? 0) >= limit.max) throw new AIError(limitMessage(feature, limit), "budget_exceeded");
}
