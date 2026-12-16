import { loadPublicShare } from "@/lib/public-share";
import { renderShareCard } from "@/lib/share-card";

export const alt = "Customer review";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const share = await loadPublicShare(token);
  if (!share) return new Response("Not found", { status: 404 });
  return renderShareCard(share, size);
}
