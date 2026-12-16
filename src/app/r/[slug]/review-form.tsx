"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { CheckCircle2, Loader2, MessageSquareText, Send, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { RATING_PROMPT } from "@/lib/constants";
import type { ConversationMessage, PublicCampaignRow } from "@/types/db";

type Question = PublicCampaignRow["questions"][number];

interface Props {
  slug: string;
  businessName: string;
  source: "link" | "qr" | "whatsapp";
  askRating: boolean;
  questions: Question[];
  conversationEnabled: boolean;
  opener: string;
  thankYou: string | null;
  accent?: string;
}

const RATING_WORDS = ["", "Very poor", "Poor", "Okay", "Good", "Excellent"];

function StarRating({ value, onChange, error }: { value: number | null; onChange: (n: number) => void; error?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{RATING_PROMPT}</legend>
      <div className="flex items-center gap-1" role="radiogroup" aria-label={RATING_PROMPT} onMouseLeave={() => setHover(null)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} star${n > 1 ? "s" : ""} — ${RATING_WORDS[n]}`}
            onMouseEnter={() => setHover(n)}
            onClick={() => onChange(n)}
            className="rounded-md p-1 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <Star className={cn("size-8 transition-colors", n <= shown ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40")} />
          </button>
        ))}
        <span className="ml-2 text-sm text-muted-foreground">{shown ? RATING_WORDS[shown] : ""}</span>
      </div>
      {error && <p className="mt-1 text-xs text-destructive">Please choose a rating.</p>}
    </fieldset>
  );
}

export function PublicReviewForm(props: Props) {
  const submissionId = useMemo(() => crypto.randomUUID(), []);
  const [mode, setMode] = useState<"form" | "conversation">(props.conversationEnabled ? "conversation" : "form");
  const [rating, setRating] = useState<number | null>(null);
  const [ratingError, setRatingError] = useState(false);
  const [name, setName] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [shareConsent, setShareConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [aiDown, setAiDown] = useState(false);

  // Conversation state
  const [messages, setMessages] = useState<ConversationMessage[]>([{ role: "assistant", content: props.opener }]);
  const [sig, setSig] = useState<string | undefined>();
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [convDone, setConvDone] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const form = useForm<Record<string, string>>({ defaultValues: Object.fromEntries(props.questions.map((q) => [q.id, ""])) });

  useEffect(() => {
    fetch(`/api/public/r/${props.slug}/visit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source: props.source }) }).catch(() => {});
  }, [props.slug, props.source]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, thinking]);

  async function submit(answers: Record<string, string>) {
    setError(null);
    if (props.askRating && !rating) {
      setRatingError(true);
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/public/r/${props.slug}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submission_id: submissionId,
          mode,
          customer_name: name.trim() || undefined,
          rating: rating ?? undefined,
          answers: mode === "form" ? Object.entries(answers).map(([question_id, answer]) => ({ question_id, answer: answer.trim() })).filter((a) => a.answer) : [],
          conversation: mode === "conversation" ? messages : undefined,
          conversation_sig: mode === "conversation" ? sig : undefined,
          share_consent: shareConsent || undefined,
          website: honeypot || undefined,
          source: props.source,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && body.ok) setDone(true);
      else setError(body.error ?? "We couldn't save your feedback. Please try again.");
    } catch {
      setError("You seem to be offline. Please check your connection and try again.");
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
        body: JSON.stringify({ messages: next, rating: rating ?? undefined, sig }),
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
        <h2 className="mt-3 text-lg font-semibold">Thank you!</h2>
        <p className="mt-1 text-sm text-muted-foreground">{props.thankYou || "Your feedback has been sent. It really helps us improve."}</p>
      </div>
    );
  }

  const customerTurns = messages.filter((m) => m.role === "customer").length;
  const lastIsCustomer = messages[messages.length - 1]?.role === "customer";

  return (
    <div className="grid gap-6">
      {props.askRating && <StarRating value={rating} onChange={(n) => { setRating(n); setRatingError(false); }} error={ratingError} />}

      {props.conversationEnabled && (
        <div className="grid grid-cols-2 rounded-lg bg-muted p-1 text-sm" role="tablist" aria-label="How would you like to answer?">
          {(["conversation", "form"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cn("rounded-md px-3 py-1.5", mode === m ? "bg-background font-medium shadow-xs" : "text-muted-foreground")}
            >
              {m === "conversation" ? "Chat" : "Quick form"}
            </button>
          ))}
        </div>
      )}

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
                <Loader2 className="inline size-3 animate-spin" /> typing…
              </div>
            )}
            <div ref={bottomRef} />
          </div>
          {aiDown && (
            <p className="text-xs text-muted-foreground">
              The assistant isn&apos;t available right now. You can keep typing and submit, or{" "}
              <button type="button" className="underline" onClick={() => setMode("form")}>switch to the quick form</button>.
            </p>
          )}
          <div className="flex items-end gap-2">
            <Textarea
              aria-label="Your message"
              rows={2}
              value={draft}
              maxLength={2000}
              placeholder={customerTurns === 0 ? "Tell us about your experience…" : convDone ? "Anything else? (optional)" : "Type your answer…"}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
            />
            <Button type="button" size="icon-lg" aria-label="Send message" onClick={sendMessage} disabled={!draft.trim() || thinking}>
              <Send />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            <MessageSquareText className="mr-1 inline size-3" />
            An AI assistant may ask up to 3 short follow-up questions. You can submit at any time.
          </p>
        </div>
      ) : (
        <form id="review-form" className="grid gap-4" onSubmit={form.handleSubmit(submit)} noValidate>
          {props.questions.map((q) => {
            const err = form.formState.errors[q.id];
            return (
              <div key={q.id} className="grid gap-1.5">
                <Label htmlFor={`q-${q.id}`}>
                  {q.prompt}
                  {!q.required && <span className="font-normal text-muted-foreground">(optional)</span>}
                </Label>
                {q.kind === "yes_no" ? (
                  <div className="flex gap-2">
                    {["yes", "no"].map((v) => (
                      <label key={v} className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-accent">
                        <input type="radio" value={v} className="accent-[var(--primary)]" {...form.register(q.id, { required: q.required })} />
                        {v === "yes" ? "Yes" : "No"}
                      </label>
                    ))}
                  </div>
                ) : q.kind === "short_text" ? (
                  <Input id={`q-${q.id}`} maxLength={2000} aria-invalid={!!err} {...form.register(q.id, { required: q.required, maxLength: 2000 })} />
                ) : (
                  <Textarea id={`q-${q.id}`} rows={3} maxLength={2000} aria-invalid={!!err} {...form.register(q.id, { required: q.required, maxLength: 2000 })} />
                )}
                {err && <p className="text-xs text-destructive">This question is required.</p>}
              </div>
            );
          })}
        </form>
      )}

      <div className="grid gap-1.5">
        <Label htmlFor="customer_name">
          Your name <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input id="customer_name" maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Leave blank to stay anonymous" />
      </div>
      <label className="flex cursor-pointer items-start gap-2.5 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 accent-[var(--primary)]" checked={shareConsent} onChange={(e) => setShareConsent(e.target.checked)} />
        <span>
          {props.businessName} may share my feedback publicly, for example on social media.{" "}
          <span className="text-muted-foreground">Only your first name is shown, or no name. Optional.</span>
        </span>
      </label>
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
        {submitting ? "Sending…" : "Submit feedback"}
      </Button>
      {mode === "conversation" && lastIsCustomer && !thinking && !aiDown && !convDone && customerTurns > 0 && (
        <p className="-mt-4 text-center text-xs text-muted-foreground">Finished? You can submit now.</p>
      )}
    </div>
  );
}
