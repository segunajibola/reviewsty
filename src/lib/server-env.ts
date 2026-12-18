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
  /** "standard" tier: text people read (replies, testimonials) and insights. See src/lib/ai/cost-policy.ts. */
  openaiModel: process.env.OPENAI_MODEL || "gpt-5.4-mini",
  /** "fast" tier: high-volume, simple work (per-review analysis, follow-up questions). */
  openaiModelFast: process.env.OPENAI_MODEL_FAST || "gpt-5.4-nano",
  /** Optional override for every task: low | medium | high. Blank = each task's own setting (cost-policy.ts). */
  openaiReasoningEffort: process.env.OPENAI_REASONING_EFFORT || "",
  openaiTimeoutMs: Number(process.env.OPENAI_TIMEOUT_MS || 45000),
  /** Speech-to-text model for voice-note reviews. */
  openaiTranscribeModel: process.env.OPENAI_TRANSCRIBE_MODEL || "gpt-4o-mini-transcribe",
  paystackSecretKey: process.env.PAYSTACK_SECRET_KEY ?? "",
  /** Lets you exercise the full billing flow without a payment provider. Never on in production unless forced. */
  billingDemoMode:
    process.env.BILLING_DEMO_MODE === "true" &&
    (process.env.NODE_ENV !== "production" || process.env.ALLOW_DEMO_BILLING_IN_PRODUCTION === "true"),
  /** Secret for signing AI conversation transcripts and hashing visitor IPs. */
  appSecret:
    process.env.APP_SECRET ||
    (serviceKey ? createHash("sha256").update("insightloop:" + serviceKey).digest("hex") : ""),
  /** Web Push (browser alerts). Generate with: npx web-push generate-vapid-keys */
  /** Public key, read here and handed to the browser as a prop, so it needs no NEXT_PUBLIC_ prefix (the old name still works). */
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "",
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY ?? "",
  vapidSubject: process.env.VAPID_SUBJECT ?? "",
  /** Comma-separated emails allowed into /admin. Empty = nobody. */
  platformAdminEmails: (process.env.PLATFORM_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
};

export const isServiceRoleConfigured = Boolean(serviceKey);
export const isOpenAIConfigured = Boolean(serverEnv.openaiApiKey);
export const isPaystackConfigured = Boolean(serverEnv.paystackSecretKey);
export const isPushConfigured = Boolean(serverEnv.vapidPublicKey && serverEnv.vapidPrivateKey && /^(mailto:|https:)/.test(serverEnv.vapidSubject));
