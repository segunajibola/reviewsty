import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { json, loadPublicCampaign } from "@/lib/public-campaign";
import { conversationTurnSchema } from "@/lib/validation";
import { countFollowUps, signTranscript, verifyTranscript } from "@/lib/ai/postprocess";
import { MAX_FOLLOW_UPS, openerFor } from "@/lib/ai/prompts";
import { nextConversationTurn } from "@/lib/ai/services";
import { isOpenAIConfigured, serverEnv } from "@/lib/server-env";
import type { ConversationMessage, LanguageCode } from "@/types/db";

export const maxDuration = 30;

const CLOSING = "Thank you — that's really helpful. Press Submit to send your feedback.";

/**
 * One AI follow-up turn. Stateless: the client sends the transcript, which is
 * HMAC-verified so assistant turns can't be forged. At most MAX_FOLLOW_UPS
 * follow-ups are ever generated. Nothing is saved until the customer submits.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/public/r/[slug]/conversation">) {
  const { slug } = await ctx.params;
  const ip = await clientIp();
  if (!rateLimit(`conv:${ip}`, 20, 10 * 60_000).ok) return json({ error: "Too many messages. Please wait a moment or use the form." }, 429);

  const parsed = conversationTurnSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid message." }, 400);
  const { messages, rating, sig, language = "en" } = parsed.data as { messages: ConversationMessage[]; rating?: number; sig?: string; language?: LanguageCode };

  const campaign = await loadPublicCampaign(slug).catch(() => null);
  if (!campaign || !campaign.accepting) return json({ error: "This feedback page isn't accepting responses right now." }, 404);
  if (!campaign.conversation_enabled || !isOpenAIConfigured) return json({ error: "ai_unavailable" }, 503);
  if (messages[messages.length - 1]?.role !== "customer") return json({ error: "Invalid conversation." }, 400);

  const opener = openerFor(campaign.business_name, language);
  if (!verifyTranscript(serverEnv.appSecret, slug, messages, opener, sig)) return json({ error: "Invalid conversation." }, 400);

  const followUps = countFollowUps(messages);
  let reply: string;
  let done: boolean;
  if (followUps >= MAX_FOLLOW_UPS) {
    reply = CLOSING;
    done = true;
  } else {
    try {
      const res = await nextConversationTurn(campaign.business_id, {
        business: { name: campaign.business_name, industry: "", businessType: "" },
        campaignQuestions: campaign.questions.map((q) => q.prompt),
        rating: rating ?? null,
        messages,
        followUpsAsked: followUps,
        language,
      });
      reply = res.reply.trim() || CLOSING;
      done = res.done || followUps + 1 >= MAX_FOLLOW_UPS;
    } catch {
      return json({ error: "ai_unavailable" }, 503);
    }
  }
  const next = [...messages, { role: "assistant" as const, content: reply }];
  return json({ reply, done, sig: signTranscript(serverEnv.appSecret, slug, next) });
}
