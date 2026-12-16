import { loadPublicShare } from "@/lib/public-share";
import { renderShareCard } from "@/lib/share-card";

/** Square 1080x1080 card for Instagram posts and WhatsApp Status. */
export async function GET(_req: Request, ctx: RouteContext<"/s/[token]/image">) {
  const { token } = await ctx.params;
  const share = await loadPublicShare(token);
  if (!share) return new Response("Not found", { status: 404 });
  const res = renderShareCard(share, { width: 1080, height: 1080 });
  res.headers.set("Content-Disposition", `inline; filename="review-${share.token}.png"`);
  return res;
}
