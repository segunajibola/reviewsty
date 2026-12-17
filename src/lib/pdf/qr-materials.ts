/**
 * Printable QR materials (A4 poster, table tent, sticker sheet, receipt card).
 * The QR code encodes the campaign link with ?s=qr so scans are counted as
 * QR visits. Codes are drawn large with a quiet zone and medium error
 * correction; tests decode them to prove they scan (tests/unit).
 */
import "server-only";
import QRCode from "qrcode";
import { degrees, rgb, type PDFDocument, type PDFFont, type PDFImage, type PDFPage, type RGB } from "pdf-lib";
import { createPdf, fitSize, hexToRgb, wrap } from "./text";
import { POSTER_TEXT } from "@/lib/i18n/public";
import type { LanguageCode } from "@/types/db";

export type QrFormat = "poster" | "tent" | "sticker" | "receipt";
export const QR_FORMATS: QrFormat[] = ["poster", "tent", "sticker", "receipt"];

export interface QrMaterialInput {
  businessName: string;
  url: string;
  format: QrFormat;
  language: LanguageCode;
  brandColor?: string | null;
  logo?: { bytes: Uint8Array; type: "png" | "jpg" } | null;
  poweredBy: string;
}

const MM = 72 / 25.4;
const INK = rgb(0.07, 0.09, 0.15);
const MUTED = rgb(0.42, 0.45, 0.5);

export async function qrPng(url: string) {
  return QRCode.toBuffer(url, { type: "png", width: 1200, margin: 4, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });
}

type Ctx = { pdf: PDFDocument; font: PDFFont; safe: (t: string) => string; qr: PDFImage; logo: PDFImage | null; accent: RGB; input: QrMaterialInput };

function centered(page: PDFPage, ctx: Ctx, text: string, y: number, size: number, color = INK, width = page.getWidth(), x0 = 0) {
  const t = ctx.safe(text);
  const w = ctx.font.widthOfTextAtSize(t, size);
  page.drawText(t, { x: x0 + (width - w) / 2, y, size, font: ctx.font, color });
}

function paragraph(page: PDFPage, ctx: Ctx, text: string, y: number, size: number, maxWidth: number, color = MUTED, width = page.getWidth(), x0 = 0) {
  const lines = wrap(ctx.font, ctx.safe(text), size, maxWidth);
  lines.forEach((line, i) => {
    const w = ctx.font.widthOfTextAtSize(line, size);
    page.drawText(line, { x: x0 + (width - w) / 2, y: y - i * size * 1.35, size, font: ctx.font, color });
  });
  return y - lines.length * size * 1.35;
}

function displayUrl(url: string) {
  return url.replace(/^https?:\/\//, "").replace(/\?.*$/, "");
}

function poster(ctx: Ctx) {
  const { input } = ctx;
  const t = POSTER_TEXT[input.language];
  const page = ctx.pdf.addPage([595.28, 841.89]); // A4
  const W = page.getWidth();
  page.drawRectangle({ x: 0, y: 841.89 - 18, width: W, height: 18, color: ctx.accent });
  let y = 760;
  if (ctx.logo) {
    const h = 56;
    const w = Math.min(200, (ctx.logo.width / ctx.logo.height) * h);
    page.drawImage(ctx.logo, { x: (W - w) / 2, y: y - h + 20, width: w, height: h });
    y -= 70;
  }
  const name = ctx.safe(input.businessName);
  centered(page, ctx, input.businessName, y, fitSize(ctx.font, name, 26, W - 100), MUTED);
  y -= 64;
  centered(page, ctx, t.heading, y, fitSize(ctx.font, ctx.safe(t.heading), 48, W - 80));
  y -= 36;
  y = paragraph(page, ctx, t.sub, y, 16, W - 140);
  const size = 300;
  const qy = y - size - 20;
  page.drawRectangle({ x: (W - size) / 2 - 12, y: qy - 12, width: size + 24, height: size + 24, borderColor: ctx.accent, borderWidth: 3 });
  page.drawImage(ctx.qr, { x: (W - size) / 2, y: qy, width: size, height: size });
  centered(page, ctx, displayUrl(input.url), qy - 40, 12, MUTED);
  centered(page, ctx, t.privacy(input.businessName), 70, 12, MUTED);
  centered(page, ctx, input.poweredBy, 46, 9, MUTED);
}

function tent(ctx: Ctx) {
  // A4 portrait folded across the middle; the top half is upside down so both sides read correctly.
  const { input } = ctx;
  const t = POSTER_TEXT[input.language];
  const page = ctx.pdf.addPage([595.28, 841.89]);
  const W = page.getWidth();
  const H = page.getHeight();
  const half = H / 2;
  for (let x = 20; x < W - 20; x += 12) page.drawLine({ start: { x, y: half }, end: { x: x + 6, y: half }, thickness: 0.5, color: MUTED });
  const drawPanel = (flip: boolean) => {
    // Draw relative to the panel; flipped panel uses 180° rotation around the page centre.
    const qs = 210;
    const items: { kind: "text"; text: string; y: number; size: number; color: RGB }[] = [
      { kind: "text", text: input.businessName, y: half - 60, size: fitSize(ctx.font, ctx.safe(input.businessName), 22, W - 120), color: MUTED },
      { kind: "text", text: t.heading, y: half - 100, size: fitSize(ctx.font, ctx.safe(t.heading), 34, W - 120), color: INK },
      { kind: "text", text: t.scan, y: half - 140 - qs - 30, size: 14, color: MUTED },
    ];
    for (const it of items) {
      const text = ctx.safe(it.text);
      const w = ctx.font.widthOfTextAtSize(text, it.size);
      if (!flip) page.drawText(text, { x: (W - w) / 2, y: it.y, size: it.size, font: ctx.font, color: it.color });
      else page.drawText(text, { x: (W + w) / 2, y: H - it.y, size: it.size, font: ctx.font, color: it.color, rotate: degrees(180) });
    }
    const qy = half - 130 - qs;
    if (!flip) page.drawImage(ctx.qr, { x: (W - qs) / 2, y: qy, width: qs, height: qs });
    else page.drawImage(ctx.qr, { x: (W + qs) / 2, y: H - qy, width: qs, height: qs, rotate: degrees(180) });
    const strip = flip ? { y: H - 14 } : { y: 0 };
    page.drawRectangle({ x: 0, y: strip.y, width: W, height: 14, color: ctx.accent });
  };
  drawPanel(false);
  drawPanel(true);
  page.drawText(ctx.safe("Fold along the dashed line"), { x: 24, y: half + 6, size: 7, font: ctx.font, color: MUTED });
}

function sticker(ctx: Ctx) {
  // 2 x 4 labels on A4 (about 99 x 67 mm each), common label sheet layout.
  const { input } = ctx;
  const t = POSTER_TEXT[input.language];
  const page = ctx.pdf.addPage([595.28, 841.89]);
  const cols = 2;
  const rows = 4;
  const mx = 4.5 * MM;
  const my = 13 * MM;
  const cw = (595.28 - mx * 2) / cols;
  const ch = (841.89 - my * 2) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = mx + c * cw;
      const y = 841.89 - my - (r + 1) * ch;
      page.drawRectangle({ x: x + 4, y: y + 4, width: cw - 8, height: ch - 8, borderColor: rgb(0.85, 0.86, 0.88), borderWidth: 0.5 });
      const qs = ch - 34;
      page.drawImage(ctx.qr, { x: x + 12, y: y + 17, width: qs, height: qs });
      const tx = x + 20 + qs;
      const tw = cw - qs - 34;
      const name = ctx.safe(input.businessName);
      page.drawText(name, { x: tx, y: y + ch - 40, size: fitSize(ctx.font, name, 13, tw, 7), font: ctx.font, color: INK });
      wrap(ctx.font, ctx.safe(t.scan), 11, tw).slice(0, 3).forEach((line, i) => {
        page.drawText(line, { x: tx, y: y + ch - 62 - i * 14, size: 11, font: ctx.font, color: MUTED });
      });
      page.drawRectangle({ x: tx, y: y + 22, width: 26, height: 3, color: ctx.accent });
    }
  }
}

function receipt(ctx: Ctx) {
  // 80 mm thermal-receipt width card.
  const { input } = ctx;
  const t = POSTER_TEXT[input.language];
  const W = 80 * MM;
  const page = ctx.pdf.addPage([W, 110 * MM]);
  let y = page.getHeight() - 26;
  const name = ctx.safe(input.businessName);
  page.drawText(name, { x: (W - ctx.font.widthOfTextAtSize(name, fitSize(ctx.font, name, 14, W - 20))) / 2, y, size: fitSize(ctx.font, name, 14, W - 20), font: ctx.font, color: INK });
  y -= 22;
  y = paragraph(page, ctx, t.heading, y, 12, W - 20, INK);
  const qs = W - 60;
  page.drawImage(ctx.qr, { x: 30, y: y - qs - 4, width: qs, height: qs });
  y = y - qs - 20;
  paragraph(page, ctx, t.scan, y, 9, W - 20);
}

export async function renderQrMaterial(input: QrMaterialInput) {
  const { pdf, font, safe } = await createPdf();
  pdf.setTitle(`${input.businessName} feedback QR`);
  pdf.setProducer(input.poweredBy);
  const qr = await pdf.embedPng(await qrPng(input.url));
  let logo: PDFImage | null = null;
  if (input.logo) {
    try {
      logo = input.logo.type === "png" ? await pdf.embedPng(input.logo.bytes) : await pdf.embedJpg(input.logo.bytes);
    } catch {
      logo = null; // unreadable logo: leave it out rather than fail
    }
  }
  const ctx: Ctx = { pdf, font, safe, qr, logo, accent: hexToRgb(input.brandColor), input };
  ({ poster, tent, sticker, receipt })[input.format](ctx);
  return pdf.save();
}
