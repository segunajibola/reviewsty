"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { CheckCircle2, ExternalLink, Loader2, MessageSquareText, Send, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { publicDict, translateQuestion, type PublicDict } from "@/lib/i18n/public";
import type { ConversationMessage, LanguageCode, PublicCampaignRow } from "@/types/db";
import { VoiceRecorder } from "./voice-recorder";

type Question = PublicCampaignRow["questions"][number];

interface Props {
  slug: string;
  businessName: string;
  source: "link" | "qr" | "whatsapp";
  askRating: boolean;
  questions: Question[];
  conversationEnabled: boolean;
  voiceEnabled: boolean;
  googleReviewUrl: string | null;
  thankYou: string | null;
  accent?: string;
  lang: LanguageCode;
}

const NAME = "__name";
const PHONE_RE = /^\+?[0-9]{7,15}$/;

function StarRating({ value, onChange, error, t }: { value: number | null; onChange: (n: number) => void; error?: boolean; t: PublicDict }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{t.ratingPrompt}</legend>
      <div className="flex items-center gap-1" role="radiogroup" aria-label={t.ratingPrompt} onMouseLeave={() => setHover(null)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} — ${t.ratingWords[n - 1]}`}
            onMouseEnter={() => setHover(n)}
            onClick={() => onChange(n)}
            className="rounded-md p-1 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <Star className={cn("size-8 transition-colors", n <= shown ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40")} />
          </button>
        ))}
        <span className="ml-2 text-sm text-muted-foreground">{shown ? t.ratingWords[shown - 1] : ""}</span>
      </div>
      {error && <p className="mt-1 text-xs text-destructive">{t.ratingError}</p>}
    </fieldset>
  );
}

/**
 * Shown to EVERY customer after they submit, whatever their rating or
 * sentiment, and only when the business has added its Google review link.
 * (Showing it only to happy customers would be "review gating".)
 */
function GoogleReviewInvite({ url, t }: { url: string; t: PublicDict }) {
  return (
    <div className="mt-6 rounded-xl border bg-muted/40 p-4 text-left">
      <p className="text-sm font-medium">{t.googleTitle}</p>
      <p className="mt-1 text-xs text-muted-foreground">{t.googleBody}</p>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border bg-background px-3 text-sm font-medium hover:bg-muted"
      >
        {t.googleButton} <ExternalLink className="size-3.5" />
      </a>
    </div>
  );
}

export function PublicReviewForm(props: Props) {
  const t = publicDict(props.lang);
  const submissionId = useMemo(() => crypto.randomUUID(), []);
  const draftKey = `rv-draft:${props.slug}`;
  const [mode, setMode] = useState<"form" | "conversation">(props.conversationEnabled ? "conversation" : "form");
  const [rating, setRating] = useState<number | null>(null);
  const [ratingError, setRatingError] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const [shareConsent, setShareConsent] = useState(false);
  const [wantsContact, setWantsContact] = useState(false);
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState(false);
  const [usedVoice, setUsedVoice] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [aiDown, setAiDown] = useState(false);

  // Conversation state
  const [messages, setMessages] = useState<ConversationMessage[]>([{ role: "assistant", content: t.opener(props.businessName) }]);
  const [sig, setSig] = useState<string | undefined>();
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [convDone, setConvDone] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const form = useForm<Record<string, string>>({
    defaultValues: { [NAME]: "", ...Object.fromEntries(props.questions.map((q) => [q.id, ""])) },
  });

  useEffect(() => {
    fetch(`/api/public/r/${props.slug}/visit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source: props.source }) }).catch(() => {});
  }, [props.slug, props.source]);

  // Keep typed answers on the phone so a dropped connection never loses them.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(draftKey) ?? "null") as Record<string, string> | null;
      if (saved && typeof saved === "object") form.reset({ ...form.getValues(), ...saved });
    } catch {
      /* storage unavailable */
    }
    return form.subscribe({
      formState: { values: true },
      callback: ({ values }) => {
        try {
          localStorage.setItem(draftKey, JSON.stringify(values));
        } catch {
          /* storage full or blocked */
        }
      },
    });
  }, [draftKey, form]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, thinking]);

  function addVoiceText(text: string) {
    setUsedVoice(true);
    if (mode === "conversation") {
      setDraft((d) => (d ? d + " " : "") + text);
      return;
    }
    const target = props.questions.find((q) => q.kind === "long_text") ?? props.questions.find((q) => q.kind === "short_text");
    if (!target) return;
    const current = form.getValues(target.id) ?? "";
    form.setValue(target.id, (current ? current + " " : "") + text, { shouldDirty: true });
  }

  async function submit(values: Record<string, string>) {
    setError(null);
    if (props.askRating && !rating) {
      setRatingError(true);
      return;
    }
    const cleanPhone = phone.replace(/[\s()-]/g, "");
    if (wantsContact && !PHONE_RE.test(cleanPhone)) {
      setPhoneError(true);
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setError(t.offline);
      return;
    }
    const name = (form.getValues(NAME) ?? "").trim();
    setSubmitting(true);
    try {
      const res = await fetch(`/api/public/r/${props.slug}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // Same id on every retry, so a resend after a network failure is never counted twice.
          submission_id: submissionId,
          mode,
          customer_name: name || undefined,
          rating: rating ?? undefined,
          answers:
            mode === "form"
              ? Object.entries(values)
                  .filter(([k]) => k !== NAME)
                  .map(([question_id, answer]) => ({ question_id, answer: (answer ?? "").trim() }))
                  .filter((a) => a.answer)
              : [],
          conversation: mode === "conversation" ? messages : undefined,
          conversation_sig: mode === "conversation" ? sig : undefined,
          share_consent: shareConsent || undefined,
          contact: wantsContact ? { phone: cleanPhone, consent: true } : undefined,
          language: props.lang,
          input_method: usedVoice ? "voice" : undefined,
          website: honeypot || undefined,
          source: props.source,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && body.ok) {
        setDone(true);
        try {
          localStorage.removeItem(draftKey);
        } catch {
          /* ignore */
        }
      } else setError(body.error ?? t.genericError);
    } catch {
      setError(t.offline);
    } finally {
      setSubmitting(false);
    }
  }

  async function sendMessage() {
    const text = draft.trim();
    if (!text || thinking) return;
    const next = [...messages, { role: "customer" as const, content: text.slice(0, 2000) }];
    setMessages(next);
    setDraft("");
    if (convDone || aiDown) return;
    setThinking(true);
    try {
      const res = await fetch(`/api/public/r/${props.slug}/conversation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next, rating: rating ?? undefined, sig, language: props.lang }),
      });
      const body = (await res.json().catch(() => ({}))) as { reply?: string; done?: boolean; sig?: string; error?: string };
      if (res.ok && body.reply) {
        setMessages([...next, { role: "assistant", content: body.reply }]);
        setSig(body.sig);
        if (body.done) setConvDone(true);
      } else {
        setAiDown(true);
      }
    } catch {
      setAiDown(true);
    } finally {
      setThinking(false);
    }
  }

  if (done) {
    return (
      <div className="py-6 text-center" role="status">
        <CheckCircle2 className="mx-auto size-10 text-emerald-600" />
        <h2 className="mt-3 text-lg font-semibold">{t.thanks}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{props.thankYou || t.thanksDefault}</p>
        {props.googleReviewUrl && <GoogleReviewInvite url={props.googleReviewUrl} t={t} />}
      </div>
    );
  }

  const customerTurns = messages.filter((m) => m.role === "customer").length;
  const lastIsCustomer = messages[messages.length - 1]?.role === "customer";

  return (
    <div className="grid gap-6">
      {props.askRating && <StarRating t={t} value={rating} onChange={(n) => { setRating(n); setRatingError(false); }} error={ratingError} />}

      {props.conversationEnabled && (
        <div className="grid grid-cols-2 rounded-lg bg-muted p-1 text-sm" role="tablist" aria-label={t.howAnswer}>
          {(["conversation", "form"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cn("rounded-md px-3 py-1.5", mode === m ? "bg-background font-medium shadow-xs" : "text-muted-foreground")}
            >
              {m === "conversation" ? t.chat : t.quickForm}
            </button>
          ))}
        </div>
      )}

      {props.voiceEnabled && <VoiceRecorder slug={props.slug} t={t} onText={addVoiceText} />}

      {mode === "conversation" ? (
        <div className="grid gap-3">
          <div className="grid max-h-[50vh] gap-2 overflow-y-auto rounded-lg border bg-muted/30 p-3" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={cn("max-w-[85%] rounded-2xl px-3 py-2 text-sm", m.role === "assistant" ? "justify-self-start bg-background ring-1 ring-border" : "justify-self-end bg-primary text-primary-foreground")}>
                {m.content}
              </div>
            ))}
            {thinking && (
              <div className="justify-self-start rounded-2xl bg-background px-3 py-2 text-sm text-muted-foreground ring-1 ring-border">
                <Loader2 className="inline size-3 animate-spin" /> {t.typing}
              </div>
            )}
            <div ref={bottomRef} />
          </div>
          {aiDown && (
            <p className="text-xs text-muted-foreground">
              {t.aiDown}{" "}
              <button type="button" className="underline" onClick={() => setMode("form")}>{t.switchToForm}</button>.
            </p>
          )}
          <div className="flex items-end gap-2">
            <Textarea
              aria-label={t.nextMessage}
              rows={2}
              value={draft}
              maxLength={2000}
              placeholder={customerTurns === 0 ? t.firstMessage : convDone ? t.doneMessage : t.nextMessage}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
            />
            <Button type="button" size="icon-lg" aria-label={t.submit} onClick={sendMessage} disabled={!draft.trim() || thinking}>
              <Send />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            <MessageSquareText className="mr-1 inline size-3" />
            {t.aiNote}
          </p>
        </div>
      ) : (
        <form id="review-form" className="grid gap-4" onSubmit={form.handleSubmit(submit)} noValidate>
          {props.questions.map((q) => {
            const err = form.formState.errors[q.id];
            const prompt = translateQuestion(t, q.prompt);
            return (
              <div key={q.id} className="grid gap-1.5">
                <Label htmlFor={`q-${q.id}`}>
                  {prompt}
                  {!q.required && <span className="font-normal text-muted-foreground">{t.optional}</span>}
                </Label>
                {q.kind === "yes_no" ? (
                  <div className="flex gap-2">
                    {/* Stored values stay "yes"/"no" whatever the page language. */}
                    {["yes", "no"].map((v) => (
                      <label key={v} className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-accent">
                        <input type="radio" value={v} className="accent-[var(--primary)]" {...form.register(q.id, { required: q.required })} />
                        {v === "yes" ? t.yes : t.no}
                      </label>
                    ))}
                  </div>
                ) : q.kind === "short_text" ? (
                  <Input id={`q-${q.id}`} maxLength={2000} aria-invalid={!!err} {...form.register(q.id, { required: q.required, maxLength: 2000 })} />
                ) : (
                  <Textarea id={`q-${q.id}`} rows={3} maxLength={2000} aria-invalid={!!err} {...form.register(q.id, { required: q.required, maxLength: 2000 })} />
                )}
                {err && <p className="text-xs text-destructive">{t.required}</p>}
              </div>
            );
          })}
        </form>
      )}

      <div className="grid gap-1.5">
        <Label htmlFor="customer_name">
          {t.yourName} <span className="font-normal text-muted-foreground">{t.optional}</span>
        </Label>
        <Input id="customer_name" maxLength={80} autoComplete="name" placeholder={t.nameHint} {...form.register(NAME, { maxLength: 80 })} />
      </div>

      <div className="grid gap-2">
        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--primary)]" checked={wantsContact} onChange={(e) => { setWantsContact(e.target.checked); setPhoneError(false); }} />
          <span>
            {t.contact(props.businessName)} <span className="text-muted-foreground">{t.contactHint}</span>
          </span>
        </label>
        {wantsContact && (
          <div className="grid gap-1.5 pl-6">
            <Label htmlFor="contact_phone">{t.phone}</Label>
            <Input
              id="contact_phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={20}
              value={phone}
              aria-invalid={phoneError}
              onChange={(e) => { setPhone(e.target.value); setPhoneError(false); }}
              placeholder="0803 123 4567"
            />
            {phoneError && <p className="text-xs text-destructive">{t.phoneError}</p>}
          </div>
        )}
        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--primary)]" checked={shareConsent} onChange={(e) => setShareConsent(e.target.checked)} />
          <span>
            {t.share(props.businessName)} <span className="text-muted-foreground">{t.shareHint}</span>
          </span>
        </label>
      </div>
      {/* Honeypot: hidden from people, tempting for bots. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website <input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
        </label>
      </div>

      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}

      <Button
        type={mode === "form" ? "submit" : "button"}
        form={mode === "form" ? "review-form" : undefined}
        size="lg"
        className="h-11 w-full text-base"
        disabled={submitting || (mode === "conversation" && (customerTurns === 0 || thinking))}
        onClick={mode === "conversation" ? () => submit({}) : undefined}
      >
        {submitting && <Loader2 className="animate-spin" />}
        {submitting ? t.sending : t.submit}
      </Button>
      {mode === "conversation" && lastIsCustomer && !thinking && !aiDown && !convDone && customerTurns > 0 && (
        <p className="-mt-4 text-center text-xs text-muted-foreground">{t.finished}</p>
      )}
    </div>
  );
}
