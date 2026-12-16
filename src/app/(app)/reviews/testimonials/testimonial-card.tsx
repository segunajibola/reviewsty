"use client";

import { useState } from "react";
import { Loader2, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { selectClass } from "@/components/form";
import { CopyButton } from "@/components/app/copy-button";
import { ActionButton } from "@/components/app/action-button";
import { useServerAction } from "@/lib/use-server-action";
import { deleteTestimonial, polishTestimonial, updateTestimonial } from "@/app/actions/improve";
import type { Testimonial } from "@/types/db";

const STATUS = [
  { value: "draft", label: "Draft" },
  { value: "awaiting_approval", label: "Awaiting customer approval" },
  { value: "approved", label: "Approved by customer" },
  { value: "rejected", label: "Customer declined" },
] as const;

export function TestimonialCard({ t, aiAllowed }: { t: Testimonial; aiAllowed: boolean }) {
  const [finalText, setFinalText] = useState(t.final_text ?? "");
  const [attribution, setAttribution] = useState(t.attribution ?? "");
  const [status, setStatus] = useState<Testimonial["status"]>(t.status);
  const [note, setNote] = useState(t.approval_note ?? "");
  const save = useServerAction();
  const polish = useServerAction();

  return (
    <div className="grid gap-4 rounded-xl border bg-card p-4">
      <div>
        <p className="text-xs font-medium text-muted-foreground">Original customer feedback (unchangeable)</p>
        <blockquote className="mt-1 border-l-2 pl-3 text-sm whitespace-pre-line">{t.original_text}</blockquote>
      </div>
      {t.draft_text && (
        <div className="rounded-lg bg-accent/40 p-3">
          <p className="flex items-center gap-1 text-xs font-medium text-accent-foreground"><Sparkles className="size-3" /> AI-polished draft — not the customer&apos;s exact words</p>
          <p className="mt-1 text-sm">{t.draft_text}</p>
          <Button size="xs" variant="outline" className="mt-2" onClick={() => setFinalText(t.draft_text ?? "")}>Use as starting point</Button>
        </div>
      )}
      <div className="grid gap-1.5">
        <label className="text-xs font-medium text-muted-foreground" htmlFor={`final-${t.id}`}>Final testimonial text (what you&apos;d publish after approval)</label>
        <Textarea id={`final-${t.id}`} rows={3} value={finalText} onChange={(e) => setFinalText(e.target.value)} placeholder="Copy the original or an edited version. Keep the meaning the same." />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label className="text-xs font-medium text-muted-foreground" htmlFor={`attr-${t.id}`}>Attribution</label>
          <Input id={`attr-${t.id}`} value={attribution} onChange={(e) => setAttribution(e.target.value)} placeholder="e.g. Ada, Lekki — as the customer prefers" />
        </div>
        <div className="grid gap-1.5">
          <label className="text-xs font-medium text-muted-foreground" htmlFor={`status-${t.id}`}>Approval status</label>
          <select id={`status-${t.id}`} className={selectClass} value={status} onChange={(e) => setStatus(e.target.value as Testimonial["status"])}>
            {STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>
      <Input aria-label="Approval note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Approval note, e.g. 'Approved by WhatsApp on 12 Dec'" />
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={save.pending}
          onClick={() => save.run(() => updateTestimonial({ id: t.id, final_text: finalText, attribution, status, approval_note: note }))}
        >
          {save.pending && <Loader2 className="animate-spin" />} Save
        </Button>
        {aiAllowed && (
          <Button size="sm" variant="outline" disabled={polish.pending} onClick={() => polish.run(() => polishTestimonial(t.id))}>
            {polish.pending ? <Loader2 className="animate-spin" /> : <Sparkles />} {t.draft_text ? "Re-polish" : "Polish with AI"}
          </Button>
        )}
        <CopyButton text={finalText || t.original_text} label="Copy text" />
        <ActionButton size="sm" variant="ghost" action={deleteTestimonial.bind(null, t.id)} confirm={{ title: "Remove this testimonial candidate?", confirmLabel: "Remove", destructive: true }}>
          <Trash2 />
        </ActionButton>
      </div>
      {status !== "approved" && <p className="text-xs text-muted-foreground">Don&apos;t publish this until the customer has approved the exact wording.</p>}
    </div>
  );
}
