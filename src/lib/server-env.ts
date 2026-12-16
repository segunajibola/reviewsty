/**
 * Server-only secrets and integration switches. Never import from client code.
 * Every integration degrades gracefully when its variables are missing.
 */
import "server-only";
import { createHash } from "node:crypto";

const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY ?? "";

export const serverEnv = {
  supabaseServiceKey: serviceKey,
  openaiApiKey: process.env.OPENAI_API_KEY ?? "",
  /** Cost-conscious default for per-review work. */
  openaiModel: process.env.OPENAI_MODEL || "gpt-5.4-mini",
  /** Used for business-wide insights on the Business plan ("advanced insights"). */
  openaiModelAdvanced: process.env.OPENAI_MODEL_ADVANCED || "gpt-5.4",
  /** Optional: low | medium | high. Only send for reasoning models that accept it. */
  openaiReasoningEffort: process.env.OPENAI_REASONING_EFFORT || "",
  openaiTimeoutMs: Number(process.env.OPENAI_TIMEOUT_MS || 45000),
  paystackSecretKey: process.env.PAYSTACK_SECRET_KEY ?? "",
  /** Lets you exercise the full billing flow without a payment provider. Never on in production unless forced. */
  billingDemoMode:
    process.env.BILLING_DEMO_MODE === "true" &&
    (process.env.NODE_ENV !== "production" || process.env.ALLOW_DEMO_BILLING_IN_PRODUCTION === "true"),
  /** Secret for signing AI conversation transcripts and hashing visitor IPs. */
  appSecret:
    process.env.APP_SECRET ||
    (serviceKey ? createHash("sha256").update("insightloop:" + serviceKey).digest("hex") : ""),
};

export const isServiceRoleConfigured = Boolean(serviceKey);
export const isOpenAIConfigured = Boolean(serverEnv.openaiApiKey);
export const isPaystackConfigured = Boolean(serverEnv.paystackSecretKey);
