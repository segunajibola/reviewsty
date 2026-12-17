import { test } from "node:test";
import assert from "node:assert/strict";
import jsQR from "jsqr";
import { PNG } from "pngjs";
import { PDFDocument } from "pdf-lib";
import { extractStaffMentions } from "@/lib/staff";
import { addMonths, annualPriceKobo, intervalMonths, periodForPayment } from "@/lib/billing/periods";
import { followUpMessage, toWhatsAppNumber, whatsappLink } from "@/lib/whatsapp";
import { TEMPLATES } from "@/lib/templates";
import { LANGUAGES, POSTER_TEXT, publicDict, translateQuestion } from "@/lib/i18n/public";
import { DEFAULT_QUESTIONS } from "@/lib/constants";
import { fallbackAnalysis } from "@/lib/ai/fallback";
import { openerFor } from "@/lib/ai/prompts";
import { googleUrlSchema, publicSubmissionSchema } from "@/lib/validation";
import { qrPng, renderQrMaterial, QR_FORMATS } from "@/lib/pdf/qr-materials";
import { safeTextFor } from "@/lib/pdf/text";
import { renderMonthlyReportPdf } from "@/lib/pdf/report";
import { delta, lagosMonthStart, shiftMonth } from "@/lib/reports";
import { checklistItems } from "@/lib/checklist";
import type { Business } from "@/types/db";

// ----------------------------------------------------------------- staff mentions
const staff = [
  { id: "s1", name: "Tunde", aliases: ["Mr T"] },
  { id: "s2", name: "Ada", aliases: [] },
];

test("staff mentions only use names the customer actually wrote", () => {
  const content = "What did you like most?\nTunde was very friendly and helpful. The waiter forgot our drinks.";
  const m = extractStaffMentions(content, staff, 4);
  assert.equal(m.length, 1, "the unnamed waiter is never attributed to anyone");
  assert.equal(m[0].staffId, "s1");
  assert.equal(m[0].sentiment, "positive");
  assert.ok(content.includes(m[0].quote), "quote is the customer's exact sentence");
});

test("staff names match whole words only, with aliases and case", () => {
  assert.equal(extractStaffMentions("Adamu served us. Great food.", staff, 5).length, 0, "Ada inside Adamu is not a mention");
  const m = extractStaffMentions("mr t was rude and slow.", staff, 2);
  assert.equal(m.length, 1);
  assert.equal(m[0].sentiment, "negative");
  assert.equal(extractStaffMentions("Who served you today, Tunde?", staff, 3).length, 0, "question lines are skipped");
});

test("mixed mentions are mixed, unclear ones neutral", () => {
  const m = extractStaffMentions("Ada was friendly. Ada was also late.", staff, 3);
  assert.equal(m[0].sentiment, "mixed");
  assert.equal(extractStaffMentions("Ada took my order.", staff, 3)[0].sentiment, "neutral");
});

// ----------------------------------------------------------------- annual billing
test("addMonths clamps month ends and handles leap years", () => {
  assert.equal(addMonths(new Date("2026-01-31T10:00:00Z"), 1).toISOString(), "2026-02-28T10:00:00.000Z");
  assert.equal(addMonths(new Date("2028-02-29T10:00:00Z"), 12).toISOString(), "2029-02-28T10:00:00.000Z");
  assert.equal(addMonths(new Date("2026-12-17T00:00:00Z"), 12).toISOString(), "2027-12-17T00:00:00.000Z");
});

test("yearly payments grant 12 months and extend a running same plan", () => {
  const now = new Date("2026-12-17T00:00:00Z");
  const fresh = periodForPayment({ now, currentPlanId: null, currentPeriodEnd: null, paidPlanId: "pro", months: intervalMonths("yearly") });
  assert.equal(fresh.end.toISOString(), "2027-12-17T00:00:00.000Z");
  const ext = periodForPayment({ now, currentPlanId: "pro", currentPeriodEnd: new Date("2027-01-10T00:00:00Z"), paidPlanId: "pro", months: 12 });
  assert.equal(ext.start.toISOString(), "2027-01-10T00:00:00.000Z");
  assert.equal(ext.end.toISOString(), "2028-01-10T00:00:00.000Z");
  assert.equal(periodForPayment({ now, currentPlanId: null, currentPeriodEnd: null, paidPlanId: "pro" }).end.toISOString(), "2027-01-17T00:00:00.000Z", "monthly unchanged");
  assert.equal(intervalMonths(undefined), 1);
});

test("annual price is 10x monthly unless configured", () => {
  assert.equal(annualPriceKobo({ price_kobo: 500000 }), 5000000);
  assert.equal(annualPriceKobo({ price_kobo: 500000, annual_price_kobo: 4500000 }), 4500000);
  assert.equal(annualPriceKobo({ price_kobo: 500000, annual_price_kobo: null }), 5000000);
});

// ----------------------------------------------------------------- WhatsApp & templates
test("WhatsApp numbers and links", () => {
  assert.equal(toWhatsAppNumber("0803 123 4567"), "2348031234567");
  assert.equal(toWhatsAppNumber("+2348031234567"), "2348031234567");
  assert.equal(toWhatsAppNumber("+447700900123"), "447700900123");
  const link = whatsappLink("08031234567", "Hello & welcome? 100%");
  assert.equal(link, "https://wa.me/2348031234567?text=Hello%20%26%20welcome%3F%20100%25");
  const msg = followUpMessage({ customerName: "Ada Obi", businessName: "Mama Put", negative: true });
  assert.ok(msg.startsWith("Hello Ada,"));
  assert.ok(!/discount|refund|free/i.test(msg), "no promises in the default message");
});

test("every template includes the link and asks for honest feedback without incentives", () => {
  const link = "https://reviewsty.vercel.app/r/abc123?s=whatsapp";
  const combos = new Set<string>();
  for (const t of TEMPLATES) {
    const body = t.body("Mama Put", link);
    assert.ok(body.includes(link), `${t.id} has the link`);
    assert.ok(!/positive review|5[- ]star|five[- ]star|discount|reward|win /i.test(body), `${t.id} doesn't gate or incentivise`);
    if (t.channel === "sms") assert.ok(body.length <= 160, `${t.id} fits one SMS (${body.length})`);
    if (t.channel === "email") assert.ok(t.subject, `${t.id} has a subject`);
    combos.add(`${t.channel}:${t.moment}`);
  }
  for (const c of ["whatsapp", "sms", "email"]) for (const m of ["after_purchase", "after_service"]) assert.ok(combos.has(`${c}:${m}`), `${c} ${m}`);
  for (const ind of ["restaurant", "salon", "freelancer"]) assert.ok(TEMPLATES.some((t) => t.industry === ind), ind);
});

// ----------------------------------------------------------------- languages
test("every language has every string and the default questions", () => {
  const keys = Object.keys(publicDict("en"));
  for (const l of LANGUAGES) {
    const d = publicDict(l.code);
    for (const k of keys) assert.ok((d as unknown as Record<string, unknown>)[k] !== undefined, `${l.code}.${k}`);
    assert.equal(d.ratingWords.length, 5);
    if (l.code !== "en") for (const q of DEFAULT_QUESTIONS) assert.notEqual(translateQuestion(d, q.prompt), q.prompt, `${l.code} translates "${q.prompt}"`);
    assert.ok(POSTER_TEXT[l.code].heading);
  }
  assert.equal(translateQuestion(publicDict("yo"), "Did Tunde serve you?"), "Did Tunde serve you?", "owner-written questions are shown as written");
});

test("English opener is unchanged (signed transcripts keep verifying)", () => {
  assert.equal(openerFor("Mama Put"), "Thanks for taking a moment to share your experience with Mama Put. How did it go?");
  assert.notEqual(openerFor("Mama Put", "ha"), openerFor("Mama Put"));
});

test("rule-based analysis never guesses at Yoruba/Igbo/Hausa words", () => {
  const yo = fallbackAnalysis("Oúnjẹ náà dùn gan-an, ṣùgbọ́n ó pẹ́ jù", 2, "yo");
  assert.equal(yo.compliments.length + yo.complaints.length, 0);
  assert.equal(yo.sentiment, "negative", "rating still counts");
  assert.match(yo.summary, /Yoruba/);
  const pcm = fallbackAnalysis("The food sweet well well but delivery late", 3, "pcm");
  assert.ok(pcm.complaints.length + pcm.compliments.length > 0, "Pidgin still uses keyword rules");
});

// ----------------------------------------------------------------- validation
test("Google review links must be https Google addresses", () => {
  for (const ok of ["https://g.page/r/CabcXYZ/review", "https://search.google.com/local/writereview?placeid=abc", "https://maps.app.goo.gl/xyz", "  "]) {
    assert.ok(googleUrlSchema.safeParse(ok).success, ok);
  }
  for (const bad of ["http://g.page/r/abc", "https://evil.com/g.page", "https://google.com.evil.com/x", "javascript:alert(1)", "not a url"]) {
    assert.equal(googleUrlSchema.safeParse(bad).success, false, bad);
  }
  assert.equal(googleUrlSchema.parse(""), null);
});

test("public submission accepts language, voice and consented contact only", () => {
  const base = { submission_id: crypto.randomUUID(), mode: "form", answers: [] };
  const ok = publicSubmissionSchema.safeParse({ ...base, language: "yo", input_method: "voice", contact: { phone: "0803 123 4567", consent: true } });
  assert.ok(ok.success);
  assert.equal(ok.data!.contact!.phone, "08031234567");
  assert.equal(publicSubmissionSchema.safeParse({ ...base, contact: { phone: "08031234567", consent: false } }).success, false, "consent must be true");
  assert.equal(publicSubmissionSchema.safeParse({ ...base, contact: { phone: "call me", consent: true } }).success, false);
  assert.equal(publicSubmissionSchema.safeParse({ ...base, language: "fr" }).success, false);
});

// ----------------------------------------------------------------- QR & PDFs
function decode(png: Buffer) {
  const img = PNG.sync.read(png);
  return jsQR(new Uint8ClampedArray(img.data), img.width, img.height)?.data ?? null;
}

test("QR codes decode back to the exact feedback link", async () => {
  for (const url of ["https://reviewsty.vercel.app/r/abc234xyz?s=qr", "https://reviewsty.vercel.app/r/k7m2p9q4r8?s=qr&lang=yo"]) {
    assert.equal(decode(await qrPng(url)), url);
  }
});

test("all QR material formats render as valid PDFs in every language", async () => {
  for (const format of QR_FORMATS) {
    for (const l of LANGUAGES) {
      const bytes = await renderQrMaterial({ businessName: "Mama Ṣadé's Kitchen", url: "https://reviewsty.vercel.app/r/abc234xyz?s=qr", format, language: l.code, brandColor: "#0f766e", poweredBy: "Reviewsty" });
      const doc = await PDFDocument.load(bytes);
      assert.equal(doc.getPageCount(), 1, `${format}/${l.code}`);
    }
  }
});

test("PDF text falls back safely for characters the font lacks", () => {
  const font = { hasGlyphForCodePoint: (cp: number) => cp < 0x260 || cp === 0x323 };
  assert.equal(safeTextFor(font, "\u1e63"), "s", "no precomposed glyph: plain letter (marks cannot be positioned)");
  assert.equal(safeTextFor(font, "e\u0300"), "\u00e8", "NFC first: precomposed glyph used when the font has it");
  assert.equal(safeTextFor({ hasGlyphForCodePoint: (cp: number) => cp < 0x80 || cp === 0x1eb9 }, "\u1eb9\u0300"), "\u1eb9", "loose tone mark dropped");
  assert.equal(safeTextFor(font, "ɗ"), "ɗ", "Latin Extended-B is in this fake font");
  const strict = { hasGlyphForCodePoint: (cp: number) => cp < 0x80 };
  assert.equal(safeTextFor(strict, "ṣé ₦500 ƙ"), "se NGN 500 k");
});

test("monthly report PDF renders, and comparisons need enough data", async () => {
  assert.equal(lagosMonthStart("2026-12").toISOString(), "2026-11-30T23:00:00.000Z");
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(delta(4.4, 4.1, true), "+0.3");
  assert.equal(delta(4.4, 4.1, false), null);
  assert.equal(delta(null, 4.1, true), null);
  const month = (m: string, reviews: number) => ({ month: m, label: m, reviews, rated: reviews, avgRating: reviews >= 5 ? 4.2 : null, analyzed: reviews, positivePct: reviews >= 5 ? 60 : null, negativePct: reviews >= 5 ? 20 : null, positive: 3, negative: 1 });
  const bytes = await renderMonthlyReportPdf(
    {
      businessName: "Mama Put",
      generatedAt: new Date().toISOString(),
      current: month("2026-12", 12),
      previous: month("2026-11", 2),
      comparable: false,
      complaints: [{ topic: "delivery time", mentions: 4 }],
      compliments: [{ topic: "food quality", mentions: 1 }],
      campaigns: [{ name: "General feedback", visits: 40, submissions: 12 }],
      followUps: { opened: 3, resolved: 2, stillOpen: 1 },
      minSample: 5,
    },
    { appName: "Reviewsty" },
  );
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1);
});

// ----------------------------------------------------------------- checklist
test("getting-started checklist is computed from real data", () => {
  const biz = { description: "", location: null, contact_phone: null, website: null, google_review_url: null, onboarding: {} } as unknown as Business;
  const empty = checklistItems({ business: biz, campaigns: 0, reviews: 0, isManager: true });
  assert.equal(empty.filter((i) => i.done).length, 0);
  const some = checklistItems({ business: { ...biz, description: "We cook", location: "Lagos", google_review_url: "https://g.page/r/x/review", onboarding: { poster_downloaded: "2026-12-17" } } as Business, campaigns: 1, reviews: 2, isManager: true });
  assert.deepEqual(some.filter((i) => !i.done).map((i) => i.key), ["templates"]);
});
