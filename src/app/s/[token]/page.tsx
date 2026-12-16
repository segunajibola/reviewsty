import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Star } from "lucide-react";
import { siteConfig } from "@/config/site";
import { logoUrl } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { loadPublicShare } from "@/lib/public-share";
import { buttonVariants } from "@/components/ui/button";

export async function generateMetadata({ params }: PageProps<"/s/[token]">): Promise<Metadata> {
  const { token } = await params;
  const share = await loadPublicShare(token).catch(() => null);
  if (!share) return { title: "Review not found", robots: { index: false } };
  const title = `${share.display_name ?? "A customer"} on ${share.business_name}`;
  const description = share.quote.length > 180 ? share.quote.slice(0, 177) + "…" : share.quote;
  return {
    title,
    description,
    // Shared on purpose, but the customer agreed to social sharing, not to search indexing.
    robots: { index: false, follow: false },
    openGraph: { title, description, type: "article" },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** Public card for a review the business chose to share and the customer agreed to. */
export default async function SharedReviewPage({ params }: PageProps<"/s/[token]">) {
  const { token } = await params;
  const share = await loadPublicShare(token).catch(() => null);
  if (!share) notFound();
  const logo = logoUrl(share.logo_path);
  const accent = share.brand_color ?? undefined;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-muted/40 px-4 py-10" style={accent ? ({ "--primary": accent } as React.CSSProperties) : undefined}>
      <article className="w-full max-w-lg overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="h-2 bg-primary" />
        <div className="p-6 sm:p-8">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logo && <img src={logo} alt="" className="size-10 rounded-md object-contain" />}
            <p className="font-semibold">{share.business_name}</p>
          </div>
          {share.rating && (
            <div className="mt-5 flex gap-1" aria-label={`${share.rating} out of 5 stars`}>
              {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={n <= share.rating! ? "size-5 fill-primary text-primary" : "size-5 text-muted-foreground/40"} />)}
            </div>
          )}
          <blockquote className="mt-4 text-xl font-medium leading-relaxed text-pretty">“{share.quote}”</blockquote>
          <p className="mt-5 text-sm font-medium">— {share.display_name ?? "A customer"}</p>
          <p className="mt-1 text-xs text-muted-foreground">Feedback received {formatDate(share.submitted_at)}. Shared with the customer&apos;s permission.</p>
        </div>
        {share.campaign_slug && (
          <div className="border-t bg-muted/30 px-6 py-4 sm:px-8">
            <Link href={`/r/${share.campaign_slug}?s=link`} className={buttonVariants({ className: "w-full" })}>Share your own experience with {share.business_name}</Link>
          </div>
        )}
      </article>
      <p className="mt-6 text-xs text-muted-foreground">Collected with <Link href="/" className="underline-offset-2 hover:underline">{siteConfig.name}</Link></p>
    </main>
  );
}
