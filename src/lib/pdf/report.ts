import "server-only";
import { rgb, type PDFPage } from "pdf-lib";
import { createPdf, hexToRgb, wrap } from "./text";
import { delta, type MonthlyReport } from "@/lib/reports";

const INK = rgb(0.07, 0.09, 0.15);
const MUTED = rgb(0.42, 0.45, 0.5);
const LINE = rgb(0.88, 0.89, 0.91);

/** One-page A4 monthly report. Every number comes from MonthlyReport (real data). */
export async function renderMonthlyReportPdf(r: MonthlyReport, opts: { brandColor?: string | null; appName: string }) {
  const { pdf, font, safe } = await createPdf();
  pdf.setTitle(`${r.businessName} – ${r.current.label} feedback report`);
  pdf.setProducer(opts.appName);
  const page: PDFPage = pdf.addPage([595.28, 841.89]);
  const W = page.getWidth();
  const M = 48;
  const accent = hexToRgb(opts.brandColor);
  let y = 841.89 - 56;

  const text = (t: string, x: number, yy: number, size: number, color = INK) => page.drawText(safe(t), { x, y: yy, size, font, color });
  const rule = () => {
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: LINE });
    y -= 18;
  };
  const heading = (t: string) => {
    text(t, M, y, 13);
    y -= 20;
  };
  const para = (t: string, size = 10, color = MUTED) => {
    for (const line of wrap(font, safe(t), size, W - 2 * M)) {
      page.drawText(line, { x: M, y, size, font, color });
      y -= size * 1.45;
    }
  };

  page.drawRectangle({ x: 0, y: 841.89 - 10, width: W, height: 10, color: accent });
  text(r.businessName, M, y, 11, MUTED);
  y -= 26;
  text(`Customer feedback report: ${r.current.label}`, M, y, 20);
  y -= 18;
  text(`Generated ${new Date(r.generatedAt).toLocaleDateString("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" })} from ${r.current.reviews} review${r.current.reviews === 1 ? "" : "s"} received this month.`, M, y, 9, MUTED);
  y -= 26;
  rule();

  // Key numbers
  const c = r.current;
  const p = r.previous;
  const tiles: { label: string; value: string; change: string | null }[] = [
    { label: "Reviews", value: String(c.reviews), change: r.comparable ? delta(c.reviews, p.reviews, true) : null },
    { label: "Average rating", value: c.avgRating !== null ? `${c.avgRating.toFixed(1)} / 5` : "Not enough", change: delta(c.avgRating, p.avgRating, r.comparable) },
    { label: "Positive", value: c.positivePct !== null ? `${c.positivePct}%` : "Not enough", change: delta(c.positivePct, p.positivePct, r.comparable, " pts") },
    { label: "Negative", value: c.negativePct !== null ? `${c.negativePct}%` : "Not enough", change: delta(c.negativePct, p.negativePct, r.comparable, " pts") },
  ];
  const tw = (W - 2 * M - 3 * 10) / 4;
  tiles.forEach((t, i) => {
    const x = M + i * (tw + 10);
    page.drawRectangle({ x, y: y - 58, width: tw, height: 64, borderColor: LINE, borderWidth: 0.8 });
    text(t.label, x + 10, y - 10, 9, MUTED);
    text(t.value, x + 10, y - 32, t.value.length > 8 ? 12 : 18);
    if (t.change) text(`${t.change} vs ${p.label.split(" ")[0]}`, x + 10, y - 48, 8, MUTED);
  });
  y -= 80;
  para(
    r.comparable
      ? `Compared with ${p.label} (${p.reviews} reviews).`
      : `No comparison with ${p.label}: both months need at least ${r.minSample} reviews (this month ${c.reviews}, last month ${p.reviews}).`,
    9,
  );
  if (c.avgRating === null || c.positivePct === null) para(`Averages and percentages are shown once there are at least ${r.minSample} rated or analysed reviews in the month.`, 9);
  y -= 6;
  rule();

  const topicList = (title: string, items: { topic: string; mentions: number }[], empty: string) => {
    heading(title);
    if (!items.length) para(empty);
    for (const t of items) {
      text(t.topic, M + 6, y, 10);
      const m = `${t.mentions} review${t.mentions === 1 ? "" : "s"}`;
      text(m, W - M - font.widthOfTextAtSize(m, 10), y, 10, MUTED);
      y -= 16;
    }
    y -= 8;
  };
  topicList("What customers complained about", r.complaints, "No complaint themes found in this month's analysed reviews.");
  topicList("What customers praised", r.compliments, "No compliment themes found in this month's analysed reviews.");
  if (r.complaints.some((t) => t.mentions === 1) || r.compliments.some((t) => t.mentions === 1)) para("Themes mentioned in only one review are single observations, not trends.", 8);
  rule();

  if (r.followUps) {
    heading("Follow-ups");
    para(`${r.followUps.opened} review${r.followUps.opened === 1 ? "" : "s"} needed attention this month; ${r.followUps.resolved} follow-up${r.followUps.resolved === 1 ? " was" : "s were"} resolved this month; ${r.followUps.stillOpen} still open at month end.`, 10, INK);
    y -= 6;
    rule();
  }

  heading("Feedback pages");
  if (!r.campaigns.length) para("No visits or reviews on any feedback page this month.");
  for (const cp of r.campaigns.slice(0, 8)) {
    text(cp.name.length > 50 ? cp.name.slice(0, 49) + "…" : cp.name, M + 6, y, 10);
    const m = `${cp.submissions} review${cp.submissions === 1 ? "" : "s"} from ${cp.visits} visit${cp.visits === 1 ? "" : "s"}`;
    text(m, W - M - font.widthOfTextAtSize(safe(m), 10), y, 10, MUTED);
    y -= 16;
  }

  page.drawText(safe(`Made with ${opts.appName}. Figures come only from feedback received through your ${opts.appName} pages.`), { x: M, y: 34, size: 8, font, color: MUTED });
  return pdf.save();
}
