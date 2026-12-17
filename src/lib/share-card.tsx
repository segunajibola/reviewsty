import { ImageResponse } from "next/og";
import { siteConfig } from "@/config/site";
import { formatDate } from "@/lib/format";
import type { PublicReviewShare } from "@/types/db";

const INK = "#171717";
const MUTED = "#666666";
const STAR_OFF = "#d4d4d4";
const DEFAULT_ACCENT = "#4f46e5";

export const CARD_STYLES = ["classic", "bold", "minimal"] as const;
export type CardStyle = (typeof CARD_STYLES)[number];
export const CARD_FORMATS = { wide: { width: 1200, height: 630 }, square: { width: 1080, height: 1080 }, story: { width: 1080, height: 1920 } } as const;
export type CardFormat = keyof typeof CARD_FORMATS;

function Star({ filled, color, size, off = STAR_OFF }: { filled: boolean; color: string; size: number; off?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" fill={filled ? color : off} />
    </svg>
  );
}

/** Long quotes are shortened for the image only, always with a visible ellipsis. */
function fitQuote(quote: string, max: number) {
  if (quote.length <= max) return quote;
  const cut = quote.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(" ") > max * 0.6 ? cut.lastIndexOf(" ") : max).trimEnd() + "…";
}

/**
 * Renders a shared review as a PNG: 1200x630 for link previews, 1080x1080 for
 * Instagram/WhatsApp Status. Only the customer's verbatim words, the derived
 * name and the real rating are shown.
 */
export function renderShareCard(share: PublicReviewShare, size: { width: number; height: number }, style: CardStyle = "classic") {
  const square = size.width === size.height;
  const story = size.height > size.width;
  const accent = share.brand_color && /^#[0-9a-f]{6}$/i.test(share.brand_color) ? share.brand_color : DEFAULT_ACCENT;
  const quote = fitQuote(share.quote, story ? 420 : square ? 320 : 220);
  const base = story ? 1.5 : square ? 1.25 : 1;
  const fontSize = Math.round((quote.length < 90 ? 54 : quote.length < 160 ? 44 : 36) * (story ? 1.7 : square ? 1.45 : 1));
  const pad = story ? 110 : square ? 88 : 72;
  const bold = style === "bold";
  const minimal = style === "minimal";
  const bg = bold ? accent : "#ffffff";
  const fg = bold ? "#ffffff" : INK;
  const muted = bold ? "rgba(255,255,255,0.8)" : MUTED;
  const starColor = bold ? "#ffffff" : accent;
  const starOff = bold ? "rgba(255,255,255,0.35)" : STAR_OFF;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: bg, color: fg, fontFamily: "sans-serif" }}>
        {!bold && !minimal && <div style={{ height: 14, width: "100%", background: accent }} />}
        <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: `${pad - 16}px ${pad}px ${pad}px`, justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: Math.round(30 * base), fontWeight: 700 }}>{share.business_name}</div>
            {share.rating ? (
              <div style={{ display: "flex", gap: 6, marginTop: 20 }}>
                {[1, 2, 3, 4, 5].map((n) => <Star key={n} filled={n <= (share.rating ?? 0)} color={starColor} off={starOff} size={Math.round(40 * base)} />)}
              </div>
            ) : null}
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {minimal && <div style={{ display: "flex", fontSize: fontSize * 2.4, lineHeight: 0.8, color: accent, fontWeight: 700 }}>“</div>}
            <div style={{ display: "flex", fontSize, lineHeight: 1.3, fontWeight: 600, letterSpacing: -0.5 }}>{minimal ? `${quote}` : `“${quote}”`}</div>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", fontSize: Math.round(24 * base), color: muted }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", color: fg, fontWeight: 600 }}>— {share.display_name ?? "A customer"}</div>
              <div style={{ display: "flex", marginTop: 6 }}>{`Feedback received ${formatDate(share.submitted_at)}`}</div>
            </div>
            <div style={{ display: "flex", fontSize: Math.round(20 * base) }}>{`via ${siteConfig.name}`}</div>
          </div>
        </div>
      </div>
    ),
    { ...size, headers: { "Cache-Control": "public, max-age=300" } },
  );
}
