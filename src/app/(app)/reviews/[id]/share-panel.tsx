"use client";

import { useState, useSyncExternalStore } from "react";
import { Download, ExternalLink, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CopyButton } from "@/components/app/copy-button";
import { useServerAction } from "@/lib/use-server-action";
import { saveShare, stopSharing } from "@/app/actions/sharing";
import { cn } from "@/lib/utils";

const noop = () => () => {};
const CARD_STYLES = [
  { id: "classic", label: "Classic" },
  { id: "bold", label: "Bold" },
  { id: "minimal", label: "Minimal" },
] as const;
const CARD_SIZES = [
  { id: "square", label: "Square" },
  { id: "story", label: "Story" },
  { id: "wide", label: "Wide" },
] as const;
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export interface ExistingShare {
  url: string;
  token: string;
  quote: string;
  attribution: "first_name" | "anonymous";
  active: boolean;
}

export function SharePanel({
  reviewId, content, defaultQuote, firstName, businessName, rating, existing, canManage,
}: {
  reviewId: string;
  content: string;
  defaultQuote: string;
  firstName: string | null;
  businessName: string;
  rating: number | null;
  existing: ExistingShare | null;
  canManage: boolean;
}) {
  const [quote, setQuote] = useState(existing?.quote ?? defaultQuote);
  const [attribution, setAttribution] = useState<"first_name" | "anonymous">(existing?.attribution ?? "first_name");
  const [share, setShare] = useState<ExistingShare | null>(existing?.active ? existing : null);
  const [editing, setEditing] = useState(!existing?.active);
  const [sharingNative, setSharingNative] = useState(false);
  const [cardStyle, setCardStyle] = useState<(typeof CARD_STYLES)[number]["id"]>("classic");
  const [cardFormat, setCardFormat] = useState<(typeof CARD_SIZES)[number]["id"]>("square");
  const { pending, run } = useServerAction();
  // Web Share API exists only in the browser (mostly mobile); false during server render.
  const canNativeShare = useSyncExternalStore(noop, () => "share" in navigator, () => false);

  const verbatim = norm(quote).length >= 3 && norm(content).includes(norm(quote));
  const name = attribution === "first_name" && firstName ? firstName : "A customer";
  const stars = rating ? "★".repeat(rating) + "☆".repeat(5 - rating) + " " : "";

  const save = () =>
    run(() => saveShare(reviewId, { quote, attribution }), {
      onSuccess: (res) => {
        const url = res.data?.url;
        if (url) setShare({ url, token: url.split("/s/")[1], quote, attribution, active: true });
        setEditing(false);
      },
    });

  if (editing || !share) {
    return (
      <div className="grid gap-3">
        <div className="grid gap-1.5">
          <label htmlFor="share-quote" className="text-sm font-medium">What to share</label>
          <Textarea id="share-quote" rows={4} maxLength={600} value={quote} onChange={(e) => setQuote(e.target.value)} disabled={!canManage} aria-invalid={!verbatim} />
          <p className={cn("text-xs", verbatim ? "text-muted-foreground" : "text-destructive")}>
            {verbatim ? "The customer's exact words. You can shorten it by deleting text, but not reword it." : "This must be copied exactly from the review. Remove anything you changed or added."}
          </p>
        </div>
        <fieldset className="grid gap-1.5" disabled={!canManage}>
          <legend className="mb-1 text-sm font-medium">Name shown</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="attr" className="accent-[var(--primary)]" checked={attribution === "first_name"} onChange={() => setAttribution("first_name")} />
            {firstName ? `First name (${firstName})` : "First name (none given, shows “A customer”)"}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="attr" className="accent-[var(--primary)]" checked={attribution === "anonymous"} onChange={() => setAttribution("anonymous")} />
            Anonymous (“A customer”)
          </label>
        </fieldset>
        {canManage ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={save} disabled={pending || !verbatim}>
              {pending ? <Loader2 className="animate-spin" /> : <Share2 />} {share || existing ? "Save and share" : "Create share link"}
            </Button>
            {share && <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Only the owner or an admin can share reviews.</p>
        )}
      </div>
    );
  }

  const text = `${stars}“${share.quote}” — ${name}, about ${businessName}`;
  const enc = encodeURIComponent;
  const links = [
    { label: "WhatsApp", href: `https://wa.me/?text=${enc(`${text}\n\n${share.url}`)}` },
    { label: "X", href: `https://x.com/intent/tweet?text=${enc(text.length > 220 ? text.slice(0, 217) + "…" : text)}&url=${enc(share.url)}` },
    { label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${enc(share.url)}` },
    { label: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(share.url)}` },
  ];
  const imageUrl = `/s/${share.token}/image?style=${cardStyle}&format=${cardFormat}`;

  async function nativeShare() {
    setSharingNative(true);
    try {
      const blob = await (await fetch(imageUrl)).blob();
      const file = new File([blob], `review-${share!.token}-${cardFormat}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: `${text}\n${share!.url}` });
      else await navigator.share({ text, url: share!.url });
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error("Sharing isn't available here. Use the buttons or download the image.");
    } finally {
      setSharingNative(false);
    }
  }

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <div className="grid min-w-0 grid-cols-1 gap-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Card design">
          {CARD_STYLES.map((st) => (
            <button key={st.id} type="button" onClick={() => setCardStyle(st.id)} aria-pressed={cardStyle === st.id} className={cn("rounded-md border px-2 py-1 text-xs", cardStyle === st.id ? "border-primary bg-accent font-medium" : "text-muted-foreground")}>
              {st.label}
            </button>
          ))}
          <span className="mx-1 w-px bg-border" aria-hidden />
          {CARD_SIZES.map((sz) => (
            <button key={sz.id} type="button" onClick={() => setCardFormat(sz.id)} aria-pressed={cardFormat === sz.id} className={cn("rounded-md border px-2 py-1 text-xs", cardFormat === sz.id ? "border-primary bg-accent font-medium" : "text-muted-foreground")}>
              {sz.label}
            </button>
          ))}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={imageUrl} src={imageUrl} alt="Preview of the shared review card" className={cn("rounded-lg border", cardFormat === "story" ? "mx-auto max-h-96 w-auto" : "w-full")} />
      </div>
      <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-2">
        <code className="min-w-0 flex-1 truncate text-xs">{share.url}</code>
        <CopyButton text={share.url} />
      </div>
      <div className="flex flex-wrap gap-2">
        {canNativeShare && (
          <Button size="sm" onClick={nativeShare} disabled={sharingNative}>{sharingNative ? <Loader2 className="animate-spin" /> : <Share2 />} Share…</Button>
        )}
        {links.map((l) => (
          <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "sm", variant: "outline" })}>{l.label}</a>
        ))}
        <a href={imageUrl} download={`review-${share.token}-${cardFormat}.png`} className={buttonVariants({ size: "sm", variant: "outline" })}><Download /> Image</a>
        <a href={share.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "sm", variant: "ghost" })}><ExternalLink /> View</a>
      </div>
      <p className="text-xs text-muted-foreground">For Instagram posts use Square; for WhatsApp Status or Instagram Stories use Story. Download the image and post it from the app. Nothing is posted automatically.</p>
      {canManage && (
        <div className="flex flex-wrap gap-2 border-t pt-3">
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Edit text or name</Button>
          <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={() => run(() => stopSharing(reviewId), { onSuccess: () => { setShare(null); setEditing(true); } })}>Stop sharing</Button>
        </div>
      )}
    </div>
  );
}
