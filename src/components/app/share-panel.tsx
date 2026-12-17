"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, ExternalLink, MessageCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button, buttonVariants } from "@/components/ui/button";
import { CopyButton } from "@/components/app/copy-button";
import { markOnboardingStep } from "@/app/actions/growth";

/** Getting-started checklist: remember that the owner really shared their link. */
const markShared = () => {
  markOnboardingStep("link_copied").catch(() => {});
};

export function sharePrefill(businessName: string, url: string) {
  return `Hi! Thank you for choosing ${businessName}. We'd really value your honest feedback — good or bad. It takes less than a minute: ${url}`;
}

export function SharePanel({ url, businessName, campaignName, paused }: { url: string; businessName: string; campaignName: string; paused: boolean }) {
  const qrUrl = `${url}?s=qr`;
  const waUrl = `${url}?s=whatsapp`;
  const [message, setMessage] = useState(() => sharePrefill(businessName, waUrl));
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    QRCode.toDataURL(qrUrl, { width: 1024, margin: 2, errorCorrectionLevel: "M", color: { dark: "#111827", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(null));
  }, [qrUrl]);

  const fileName = `${campaignName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "campaign"}-qr.png`;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_220px]">
      <div className="grid gap-4">
        {paused && (
          <p className="rounded-lg border border-amber-500/30 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            This campaign is paused. The link opens but won&apos;t accept feedback until you activate it.
          </p>
        )}
        <div className="grid gap-1.5">
          <label htmlFor="share-url" className="text-sm font-medium">Review link</label>
          <div className="flex gap-2">
            <Input id="share-url" readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
            <CopyButton text={url} onCopied={markShared} />
            <a href={url} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })} aria-label="Open review page">
              <ExternalLink />
            </a>
          </div>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="wa-message" className="text-sm font-medium">WhatsApp message</label>
          <Textarea id="wa-message" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noreferrer"
              onClick={markShared}
              className={buttonVariants({ size: "sm" }) + " bg-[#128c4a] hover:bg-[#128c4a]/90"}
            >
              <MessageCircle /> Share on WhatsApp
            </a>
            <CopyButton text={message} label="Copy message" onCopied={markShared} />
          </div>
          <p className="text-xs text-muted-foreground">
            WhatsApp opens with this message ready. You choose who to send it to — nothing is sent automatically.
          </p>
        </div>
      </div>
      <div className="grid content-start justify-items-center gap-2 rounded-lg border p-3">
        {qr ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt={`QR code for ${campaignName}`} className="size-44" />
        ) : (
          <div className="size-44 animate-pulse rounded bg-muted" />
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!qr}
          onClick={() => {
            if (!qr) return;
            const a = document.createElement("a");
            a.href = qr;
            a.download = fileName;
            a.click();
          }}
        >
          <Download /> Download PNG
        </Button>
        <p className="text-center text-xs text-muted-foreground">Print it on receipts, tables or packaging.</p>
      </div>
    </div>
  );
}
