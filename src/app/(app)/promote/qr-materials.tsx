"use client";

import { useState } from "react";
import { Download, ExternalLink } from "lucide-react";
import { Label } from "@/components/ui/label";
import { buttonVariants } from "@/components/ui/button";
import { selectClass } from "@/components/form";
import { LANGUAGES } from "@/lib/i18n/public";

const FORMATS = [
  { id: "poster", label: "A4 poster", hint: "For walls, doors and counters." },
  { id: "tent", label: "Table tent", hint: "Print on A4, fold along the dashed line, stand it on a table." },
  { id: "sticker", label: "Sticker sheet", hint: "8 stickers on A4 (99 × 67 mm labels) for packaging and bags." },
  { id: "receipt", label: "Receipt card", hint: "80 mm wide, for thermal receipt printers or small cards." },
] as const;

export function QrMaterials({ campaigns }: { campaigns: { id: string; name: string; paused: boolean }[] }) {
  const [campaign, setCampaign] = useState(campaigns[0].id);
  const [format, setFormat] = useState<(typeof FORMATS)[number]["id"]>("poster");
  const [lang, setLang] = useState("en");
  const q = new URLSearchParams({ campaign, format, lang });
  const src = `/api/promote/qr?${q}`;
  const current = FORMATS.find((f) => f.id === format)!;
  const paused = campaigns.find((c) => c.id === campaign)?.paused;

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <div className="grid content-start gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="qr-campaign">Feedback page</Label>
          <select id="qr-campaign" className={selectClass} value={campaign} onChange={(e) => setCampaign(e.target.value)}>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>{c.name}{c.paused ? " (paused)" : ""}</option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="qr-format">Type</Label>
          <select id="qr-format" className={selectClass} value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
            {FORMATS.map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">{current.hint}</p>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="qr-lang">Language on the print</Label>
          <select id="qr-lang" className={selectClass} value={lang} onChange={(e) => setLang(e.target.value)}>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">The feedback page also opens in this language.</p>
        </div>
        {paused && <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">This page is paused. People who scan will see that it isn&apos;t accepting feedback.</p>}
        <div className="flex flex-wrap gap-2">
          <a href={`${src}&download=1`} className={buttonVariants({ size: "sm" })}>
            <Download /> Download PDF
          </a>
          <a href={src} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "sm", variant: "outline" })}>
            <ExternalLink /> Open
          </a>
        </div>
        <p className="text-xs text-muted-foreground">Tip: print at 100% size (not &ldquo;fit to page&rdquo;) and test-scan with your phone before printing many.</p>
      </div>
      <div className="min-h-96 overflow-hidden rounded-lg border bg-muted/40">
        <iframe key={src} src={src} title="Preview" className="h-[560px] w-full" />
      </div>
    </div>
  );
}
