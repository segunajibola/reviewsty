import type { Metadata } from "next";
import { Star } from "lucide-react";
import { siteConfig } from "@/config/site";
import { logoUrl, publicEnv } from "@/lib/env";
import { loadPublicWidget } from "@/lib/public-widget";

export const metadata: Metadata = { title: "Customer reviews", robots: { index: false, follow: false } };
export const revalidate = 300;

/**
 * The review widget businesses put on their own websites (in an iframe).
 * Shows only reviews customers agreed to share; contains no private data.
 * Options: ?theme=dark, ?max=1..12, ?layout=list|grid
 */
export default async function EmbedPage({ params, searchParams }: PageProps<"/embed/[token]">) {
  const { token } = await params;
  const sp = await searchParams;
  const w = await loadPublicWidget(token);
  const dark = sp.theme === "dark";
  const max = Math.min(12, Math.max(1, Number(sp.max) || 6));
  const grid = sp.layout === "grid";
  const fg = dark ? "#f4f4f5" : "#18181b";
  const muted = dark ? "#a1a1aa" : "#71717a";
  const card = dark ? "#27272a" : "#ffffff";
  const border = dark ? "#3f3f46" : "#e4e4e7";
  const accent = w?.brand_color ?? (dark ? "#a5b4fc" : "#4f46e5");

  if (!w || !w.reviews.length) {
    return (
      <main style={{ color: muted, background: dark ? "#18181b" : "#ffffff", minHeight: "100vh", padding: 12, fontSize: 13 }}>
        {w ? "No reviews to show yet." : "This review widget is turned off."}
      </main>
    );
  }
  const logo = logoUrl(w.logo_path);
  const reviews = w.reviews.slice(0, max);

  return (
    <main style={{ color: fg, background: dark ? "#18181b" : "#ffffff", minHeight: "100vh", padding: 8, fontSize: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {logo && <img src={logo} alt="" style={{ height: 24, width: "auto" }} />}
        <strong>What customers say about {w.business_name}</strong>
      </div>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: grid ? "repeat(auto-fill, minmax(240px, 1fr))" : "1fr" }}>
        {reviews.map((r) => (
          <figure key={r.token} style={{ margin: 0, background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 14 }}>
            {r.rating && (
              <div aria-label={`${r.rating} out of 5 stars`} style={{ display: "flex", gap: 2, marginBottom: 6 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} size={14} fill={n <= r.rating! ? accent : "none"} color={n <= r.rating! ? accent : border} />
                ))}
              </div>
            )}
            <blockquote style={{ margin: 0, lineHeight: 1.5 }}>“{r.quote}”</blockquote>
            <figcaption style={{ marginTop: 8, color: muted, fontSize: 12 }}>— {r.display_name ?? "A customer"}</figcaption>
          </figure>
        ))}
      </div>
      <p style={{ marginTop: 10, fontSize: 11, color: muted }}>
        Shared with each customer&apos;s permission ·{" "}
        <a href={publicEnv.siteUrl || "/"} target="_blank" rel="noopener noreferrer" style={{ color: muted }}>
          {siteConfig.name}
        </a>
      </p>
    </main>
  );
}
