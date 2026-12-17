/**
 * Shared PDF helpers: the embedded font and text that is safe for it.
 * Server-only (reads the font file from disk).
 */
import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type RGB } from "pdf-lib";

let fontBytes: Promise<Buffer> | null = null;
function loadFontBytes() {
  fontBytes ??= readFile(join(process.cwd(), "src/assets/fonts/Geist-Regular.ttf"));
  return fontBytes;
}

const MANUAL: Record<string, string> = { "₦": "NGN ", "★": "*", "☆": "*", "ɗ": "d", "Ɗ": "D", "ƙ": "k", "Ƙ": "K", "ƴ": "y", "Ƴ": "Y", "’": "'", "‘": "'" };

type GlyphFont = { hasGlyphForCodePoint(cp: number): boolean };

/**
 * Makes text drawable with the embedded font. Precomposed letters the font has
 * (ẹ ọ é à …) are kept. pdf-lib doesn't position combining accents, so loose
 * marks are dropped and letters without a precomposed glyph (ṣ, ẹ̀) fall back
 * to the plain letter (s, ẹ): readable, but some Yoruba tone marks are lost
 * in print. The web pages show every mark correctly.
 */
export function safeTextFor(font: GlyphFont, text: string) {
  let out = "";
  for (const ch of text.normalize("NFC")) {
    const cp = ch.codePointAt(0)!;
    if (/\p{M}/u.test(ch)) continue;
    if (ch === "\n" || font.hasGlyphForCodePoint(cp)) {
      out += ch;
      continue;
    }
    const parts = ch.normalize("NFD");
    const base = parts.replace(/\p{M}/gu, "");
    if (base && [...base].every((p) => font.hasGlyphForCodePoint(p.codePointAt(0)!))) {
      out += base;
      continue;
    }
    out += MANUAL[ch] ?? "?";
  }
  return out;
}

export async function createPdf() {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const bytes = await loadFontBytes();
  const font = await pdf.embedFont(bytes, { subset: true });
  const glyphs = fontkit.create(bytes) as unknown as GlyphFont;
  const safe = (t: string) => safeTextFor(glyphs, t);
  return { pdf, font, safe };
}

export function hexToRgb(hex: string | null | undefined, fallback: RGB = rgb(0.31, 0.27, 0.9)): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? "");
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Greedy word wrap to a width. */
export function wrap(font: PDFFont, text: string, size: number, maxWidth: number) {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(test, size) <= maxWidth || !line) line = test;
      else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Shrinks the size until a single line fits. */
export function fitSize(font: PDFFont, text: string, size: number, maxWidth: number, min = 10) {
  let s = size;
  while (s > min && font.widthOfTextAtSize(text, s) > maxWidth) s -= 1;
  return s;
}
