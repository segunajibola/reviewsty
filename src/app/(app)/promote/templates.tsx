"use client";

import { useState } from "react";
import { Mail, MessageCircle, Smartphone } from "lucide-react";
import { Label } from "@/components/ui/label";
import { selectClass } from "@/components/form";
import { CopyButton } from "@/components/app/copy-button";
import { CHANNEL_LABEL, INDUSTRY_LABEL, MOMENT_LABEL, TEMPLATES, type TemplateChannel, type TemplateIndustry } from "@/lib/templates";
import { markOnboardingStep } from "@/app/actions/growth";

const SOURCE: Record<TemplateChannel, string> = { whatsapp: "whatsapp", sms: "link", email: "link" };

export function TemplateLibrary({ businessName, campaigns }: { businessName: string; campaigns: { id: string; name: string; url: string }[] }) {
  const [campaign, setCampaign] = useState(campaigns[0].id);
  const [channel, setChannel] = useState<TemplateChannel | "">("");
  const [industry, setIndustry] = useState<TemplateIndustry | "">("");
  const base = campaigns.find((c) => c.id === campaign)!.url;
  const list = TEMPLATES.filter((t) => (!channel || t.channel === channel) && (!industry || t.industry === industry || t.industry === "general"));
  const mark = () => {
    markOnboardingStep("templates_copied").catch(() => {});
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor="t-campaign">Link to</Label>
          <select id="t-campaign" className={selectClass} value={campaign} onChange={(e) => setCampaign(e.target.value)}>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="t-channel">Channel</Label>
          <select id="t-channel" className={selectClass} value={channel} onChange={(e) => setChannel(e.target.value as TemplateChannel | "")}>
            <option value="">All</option>
            {(Object.keys(CHANNEL_LABEL) as TemplateChannel[]).map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="t-industry">Business type</Label>
          <select id="t-industry" className={selectClass} value={industry} onChange={(e) => setIndustry(e.target.value as TemplateIndustry | "")}>
            <option value="">All</option>
            {(Object.keys(INDUSTRY_LABEL) as TemplateIndustry[]).map((i) => <option key={i} value={i}>{INDUSTRY_LABEL[i]}</option>)}
          </select>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {list.map((t) => {
          const link = `${base}?s=${SOURCE[t.channel]}`;
          const body = t.body(businessName, link);
          const subject = t.subject?.(businessName);
          const open =
            t.channel === "whatsapp"
              ? { href: `https://wa.me/?text=${encodeURIComponent(body)}`, label: "Open WhatsApp", icon: MessageCircle }
              : t.channel === "sms"
                ? { href: `sms:?&body=${encodeURIComponent(body)}`, label: "Open SMS", icon: Smartphone }
                : { href: `mailto:?subject=${encodeURIComponent(subject ?? "")}&body=${encodeURIComponent(body)}`, label: "Open email", icon: Mail };
          return (
            <article key={t.id} className="flex flex-col rounded-lg border p-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span className="rounded bg-muted px-1.5 py-0.5 font-medium text-foreground">{CHANNEL_LABEL[t.channel]}</span>
                <span>{MOMENT_LABEL[t.moment]}</span>
                {t.industry !== "general" && <span>· {INDUSTRY_LABEL[t.industry]}</span>}
              </div>
              <h3 className="mt-1.5 text-sm font-medium">{t.title}</h3>
              {subject && <p className="mt-1 text-xs"><span className="text-muted-foreground">Subject:</span> {subject}</p>}
              <p className="mt-1.5 flex-1 rounded-md bg-muted/50 p-2 text-sm whitespace-pre-line">{body}</p>
              {t.channel === "sms" && <p className="mt-1 text-xs text-muted-foreground">{body.length} characters{body.length > 160 ? " (sent as 2 SMS)" : ""}</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                <CopyButton text={subject ? `Subject: ${subject}\n\n${body}` : body} onCopied={mark} />
                <a href={open.href} target={t.channel === "whatsapp" ? "_blank" : undefined} rel="noopener noreferrer" onClick={mark} className="inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-xs font-medium hover:bg-muted">
                  <open.icon className="size-3.5" /> {open.label}
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
