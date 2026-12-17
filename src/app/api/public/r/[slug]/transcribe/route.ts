import { createHash } from "node:crypto";
import { toFile } from "openai";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { json, loadPublicCampaign } from "@/lib/public-campaign";
import { isOpenAIConfigured, serverEnv } from "@/lib/server-env";
import { AIError, assertAIBudget, getClient, logUsage } from "@/lib/ai/client";

export const maxDuration = 60;

/** Voice notes are capped at 60 s in the browser (~32 kbps); this leaves headroom. */
const MAX_BYTES = 1_000_000;
const MIN_BYTES = 2_000;
const TYPES: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "mp4",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-m4a": "m4a",
  "audio/aac": "m4a",
};

/** Same recording sent twice (double tap, retry) is transcribed once. Per instance, best effort. */
const recent = new Map<string, { text: string; at: number }>();
const DEDUPE_MS = 15 * 60_000;

/**
 * Voice-note review: audio in, editable text out.
 * - Pro/Business only (checked here from the campaign's plan, not the browser).
 * - The audio is sent to OpenAI for transcription and never stored by us.
 * - The customer sees and can edit the text before submitting; the original
 *   recording is discarded.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/public/r/[slug]/transcribe">) {
  const { slug } = await ctx.params;
  if (!rateLimit(`voice:${await clientIp()}`, 6, 10 * 60_000).ok) return json({ error: "rate_limited" }, 429);

  const campaign = await loadPublicCampaign(slug).catch(() => null);
  if (!campaign || !campaign.accepting || campaign.limit_reached) return json({ error: "not_accepting" }, 404);
  if (!campaign.voice_enabled) return json({ error: "voice_not_on_plan" }, 403);
  if (!isOpenAIConfigured) return json({ error: "voice_unavailable" }, 503);

  const form = await request.formData().catch(() => null);
  const file = form?.get("audio");
  if (!(file instanceof Blob)) return json({ error: "no_audio" }, 400);
  const type = file.type.split(";")[0].trim().toLowerCase();
  const ext = TYPES[type];
  if (!ext) return json({ error: "unsupported_format" }, 415);
  if (file.size > MAX_BYTES) return json({ error: "too_long" }, 413);
  if (file.size < MIN_BYTES) return json({ error: "too_short" }, 400);

  const bytes = Buffer.from(await file.arrayBuffer());
  const hash = createHash("sha256").update(slug).update(bytes).digest("hex");
  const now = Date.now();
  for (const [k, v] of recent) if (now - v.at > DEDUPE_MS) recent.delete(k);
  const cached = recent.get(hash);
  if (cached) return json({ text: cached.text, cached: true });

  try {
    await assertAIBudget(campaign.business_id, "transcription");
  } catch (e) {
    if (e instanceof AIError) return json({ error: "busy" }, 429);
    throw e;
  }

  const model = serverEnv.openaiTranscribeModel;
  try {
    const result = await getClient().audio.transcriptions.create({
      file: await toFile(bytes, `voice.${ext}`, { type }),
      model,
      // A hint only; the model keeps whatever language was actually spoken.
      prompt: "Customer feedback for a Nigerian small business. The speaker may use English, Nigerian Pidgin, Yoruba, Igbo or Hausa.",
    });
    const text = (result.text ?? "").trim().slice(0, 2000);
    await logUsage({ business_id: campaign.business_id, feature: "transcription", model, prompt_tokens: 0, completion_tokens: 0, success: true });
    if (!text) return json({ error: "empty" }, 422);
    recent.set(hash, { text, at: now });
    return json({ text });
  } catch (e) {
    await logUsage({ business_id: campaign.business_id, feature: "transcription", model, prompt_tokens: 0, completion_tokens: 0, success: false, error_code: "provider_error" });
    console.error("[voice] transcription failed", e instanceof Error ? e.message : e);
    return json({ error: "failed" }, 502);
  }
}
