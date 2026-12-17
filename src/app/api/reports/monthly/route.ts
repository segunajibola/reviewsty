import { growthReady, requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buildMonthlyReport, currentLagosMonth, isValidMonth } from "@/lib/reports";
import { renderMonthlyReportPdf } from "@/lib/pdf/report";
import { siteConfig } from "@/config/site";

export const maxDuration = 30;

/** Monthly report PDF for the signed-in business (all queries run under RLS). */
export async function GET(request: Request) {
  const ws = await requireWorkspace();
  const sp = new URL(request.url).searchParams;
  const month = sp.get("month") ?? currentLagosMonth();
  if (!isValidMonth(month)) return new Response("Bad month", { status: 400 });
  const supabase = await createClient();
  const report = await buildMonthlyReport(supabase, { businessId: ws.business.id, businessName: ws.business.name, month, followUps: growthReady(ws) });
  const bytes = await renderMonthlyReportPdf(report, { brandColor: ws.can("branding") ? ws.business.brand_color : null, appName: siteConfig.name });
  const name = `${ws.business.name}-report-${month}`.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${sp.get("download") === "1" ? "attachment" : "inline"}; filename="${name}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
