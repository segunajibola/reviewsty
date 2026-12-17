import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/request";
import { logoUrl } from "@/lib/env";
import { parseLanguage } from "@/lib/i18n/public";
import { QR_FORMATS, renderQrMaterial, type QrFormat } from "@/lib/pdf/qr-materials";
import { siteConfig } from "@/config/site";

export const maxDuration = 30;

async function fetchLogo(path: string | null) {
  const url = logoUrl(path);
  if (!url) return null;
  const type = /\.png$/i.test(url) ? "png" : /\.jpe?g$/i.test(url) ? "jpg" : null;
  if (!type) return null; // WebP can't be embedded in PDFs; the poster just shows the name.
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    return bytes.byteLength <= 2_000_000 ? { bytes, type: type as "png" | "jpg" } : null;
  } catch {
    return null;
  }
}

/** Printable QR PDF for one of the signed-in business's campaigns. */
export async function GET(request: Request) {
  const ws = await requireWorkspace();
  const sp = new URL(request.url).searchParams;
  const campaignId = sp.get("campaign") ?? "";
  const format = (sp.get("format") ?? "poster") as QrFormat;
  if (!/^[0-9a-f-]{36}$/i.test(campaignId) || !QR_FORMATS.includes(format)) return new Response("Bad request", { status: 400 });
  const language = parseLanguage(sp.get("lang"));

  const supabase = await createClient();
  const { data } = await supabase.from("campaigns").select("slug, name").eq("id", campaignId).eq("business_id", ws.business.id).maybeSingle();
  const campaign = data as { slug: string; name: string } | null;
  if (!campaign) return new Response("Not found", { status: 404 });

  const q = new URLSearchParams({ s: "qr", ...(language !== "en" ? { lang: language } : {}) });
  const url = `${await siteOrigin()}/r/${campaign.slug}?${q}`;
  const branded = ws.can("branding");
  const bytes = await renderQrMaterial({
    businessName: ws.business.name,
    url,
    format,
    language,
    brandColor: branded ? ws.business.brand_color : null,
    logo: branded ? await fetchLogo(ws.business.logo_path) : null,
    poweredBy: siteConfig.name,
  });

  // Getting-started checklist (ignored before migration 8).
  await supabase.rpc("mark_onboarding_step" as never, { p_business: ws.business.id, p_step: "poster_downloaded" } as never);

  const name = `${ws.business.name}-${format}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${sp.get("download") === "1" ? "attachment" : "inline"}; filename="${name}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
