import { loadPublicShare } from "@/lib/public-share";
import { CARD_FORMATS, CARD_STYLES, renderShareCard, type CardFormat, type CardStyle } from "@/lib/share-card";

/**
 * Downloadable share card. Defaults to the square 1080x1080 card (Instagram
 * posts, WhatsApp Status). ?format=wide|square|story ?style=classic|bold|minimal
 */
export async function GET(req: Request, ctx: RouteContext<"/s/[token]/image">) {
  const { token } = await ctx.params;
  const share = await loadPublicShare(token);
  if (!share) return new Response("Not found", { status: 404 });
  const sp = new URL(req.url).searchParams;
  const format = (sp.get("format") ?? "square") as CardFormat;
  const style = (sp.get("style") ?? "classic") as CardStyle;
  const size = CARD_FORMATS[format] ?? CARD_FORMATS.square;
  const res = renderShareCard(share, size, CARD_STYLES.includes(style) ? style : "classic");
  res.headers.set("Content-Disposition", `inline; filename="review-${share.token}-${format in CARD_FORMATS ? format : "square"}.png"`);
  return res;
}
