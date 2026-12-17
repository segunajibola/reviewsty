import type { Metadata } from "next";
import Link from "next/link";
import { Download, ExternalLink } from "lucide-react";
import { growthReady, requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buildMonthlyReport, currentLagosMonth, delta, isValidMonth, monthLabel, shiftMonth } from "@/lib/reports";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader, Section, Stat } from "@/components/app/bits";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Monthly report" };

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const ws = await requireWorkspace();
  const sp = await searchParams;
  const thisMonth = currentLagosMonth();
  const month = isValidMonth(sp.month) && sp.month <= thisMonth ? sp.month : thisMonth;
  const supabase = await createClient();
  const r = await buildMonthlyReport(supabase, { businessId: ws.business.id, businessName: ws.business.name, month, followUps: growthReady(ws) });
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(thisMonth, -i));
  const pdf = `/api/reports/monthly?month=${month}`;
  const c = r.current;
  const vs = (d: string | null) => (d ? `${d} vs ${r.previous.label}` : r.comparable ? undefined : "No comparison (too little data)");

  return (
    <>
      <PageHeader
        title="Monthly report"
        description="A one-page summary of the month, made only from feedback you actually received. Share it with your team or keep it for your records."
        actions={
          <>
            <a href={`${pdf}&download=1`} className={buttonVariants({ size: "sm" })}><Download /> Download PDF</a>
            <a href={pdf} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "sm", variant: "outline" })}><ExternalLink /> Open</a>
          </>
        }
      />
      <nav aria-label="Month" className="mb-4 flex gap-1 overflow-x-auto pb-1">
        {months.map((m) => (
          <Link key={m} href={m === thisMonth ? "/reports" : `/reports?month=${m}`} scroll={false} aria-current={m === month ? "page" : undefined} className={cn("rounded-full border px-3 py-1 text-xs whitespace-nowrap", m === month ? "border-primary bg-accent font-medium" : "text-muted-foreground hover:bg-muted")}>
            {monthLabel(m)}
          </Link>
        ))}
      </nav>
      {month === thisMonth && <p className="mb-4 text-xs text-muted-foreground">This month isn&apos;t over yet, so the numbers will still change.</p>}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Reviews" value={c.reviews} hint={vs(delta(c.reviews, r.previous.reviews, r.comparable))} />
        <Stat label="Average rating" value={c.avgRating !== null ? `${c.avgRating.toFixed(1)} ★` : "—"} hint={c.avgRating === null ? `Needs ${r.minSample} ratings (has ${c.rated})` : vs(delta(c.avgRating, r.previous.avgRating, r.comparable))} />
        <Stat label="Positive" value={c.positivePct !== null ? `${c.positivePct}%` : "—"} hint={c.positivePct === null ? `Needs ${r.minSample} analysed (has ${c.analyzed})` : vs(delta(c.positivePct, r.previous.positivePct, r.comparable, " pts"))} />
        <Stat label="Negative" value={c.negativePct !== null ? `${c.negativePct}%` : "—"} hint={c.negativePct === null ? `Needs ${r.minSample} analysed` : vs(delta(c.negativePct, r.previous.negativePct, r.comparable, " pts"))} />
      </div>
      {!r.comparable && (
        <p className="mb-6 rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          Not comparing with {r.previous.label}: each month needs at least {r.minSample} reviews ({c.label}: {c.reviews}, {r.previous.label}: {r.previous.reviews}).
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Complaint themes">
          {r.complaints.length ? <ul className="grid gap-1 text-sm">{r.complaints.map((t) => <li key={t.topic} className="flex justify-between"><span>{t.topic}</span><span className="text-muted-foreground tabular-nums">{t.mentions}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">None found this month.</p>}
        </Section>
        <Section title="Compliment themes">
          {r.compliments.length ? <ul className="grid gap-1 text-sm">{r.compliments.map((t) => <li key={t.topic} className="flex justify-between"><span>{t.topic}</span><span className="text-muted-foreground tabular-nums">{t.mentions}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">None found this month.</p>}
        </Section>
        <Section title="Follow-ups">
          {r.followUps ? (
            <p className="text-sm">{r.followUps.opened} needed attention · {r.followUps.resolved} resolved · {r.followUps.stillOpen} still open</p>
          ) : (
            <p className="text-sm text-muted-foreground">Available after the latest database update.</p>
          )}
        </Section>
      </div>
    </>
  );
}
