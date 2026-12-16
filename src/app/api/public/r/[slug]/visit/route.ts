import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp, visitorFingerprint } from "@/lib/request";
import { json } from "@/lib/public-campaign";

/** Records a unique visitor-day for campaign analytics. Never counts as a review. */
export async function POST(request: Request, ctx: RouteContext<"/api/public/r/[slug]/visit">) {
  const { slug } = await ctx.params;
  if (!/^[a-z0-9-]{6,64}$/i.test(slug)) return json({ ok: false }, 400);
  if (!rateLimit(`visit:${await clientIp()}`, 30, 60_000).ok) return json({ ok: false }, 429);
  const body = (await request.json().catch(() => ({}))) as { source?: string };
  try {
    await createAdminClient().rpc("record_campaign_visit", {
      p_slug: slug,
      p_visitor_hash: await visitorFingerprint(),
      p_source: ["link", "qr", "whatsapp"].includes(body.source ?? "") ? body.source : "link",
    } as never);
  } catch {
    // Analytics are best effort.
  }
  return json({ ok: true });
}
