"use client";

import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CopyButton } from "@/components/app/copy-button";
import { useServerAction } from "@/lib/use-server-action";
import { generateReplyDraft, saveReply } from "@/app/actions/reviews";
import { cn } from "@/lib/utils";

const TONES = [
  { value: "professional", label: "Professional" },
  { value: "friendly", label: "Friendly" },
  { value: "apologetic", label: "Apologetic" },
  { value: "appreciative", label: "Appreciative" },
] as const;

export function ReplyComposer({ reviewId, aiAllowed, suggestedTone }: { reviewId: string; aiAllowed: boolean; suggestedTone: (typeof TONES)[number]["value"] }) {
  const [tone, setTone] = useState<(typeof TONES)[number]["value"]>(suggestedTone);
  const [text, setText] = useState("");
  const [fromAI, setFromAI] = useState(false);
  const gen = useServerAction();
  const save = useServerAction();

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tone">
        {TONES.map((t) => (
          <button
            key={t.value}
            type="button"
            role="radio"
            aria-checked={tone === t.value}
            onClick={() => setTone(t.value)}
            className={cn("rounded-full border px-3 py-1 text-xs", tone === t.value ? "border-primary bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-muted")}
          >
            {t.label}
          </button>
        ))}
      </div>
      <Textarea
        aria-label="Response"
        rows={6}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={aiAllowed ? "Generate a draft, then edit it before using it — or write your own." : "Write your response here."}
      />
      {fromAI && <p className="text-xs text-muted-foreground">AI draft — check and edit it before sending. Replace any [bracketed] placeholders.</p>}
      <div className="flex flex-wrap gap-2">
        {aiAllowed ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={gen.pending}
            onClick={() =>
              gen.run(() => generateReplyDraft(reviewId, tone), { refresh: false }).then((res) => {
                if (res.data?.text) {
                  setText(res.data.text);
                  setFromAI(true);
                }
              })
            }
          >
            {gen.pending ? <Loader2 className="animate-spin" /> : <Sparkles />} {text ? "Regenerate" : "Generate draft"}
          </Button>
        ) : (
          <a href="/billing" className="text-xs text-muted-foreground underline">AI drafts are on the Pro plan</a>
        )}
        <CopyButton text={text} label="Copy" />
        <Button
          type="button"
          size="sm"
          disabled={!text.trim() || save.pending}
          onClick={() =>
            save.run(() => saveReply({ review_id: reviewId, tone: fromAI ? tone : "custom", content: text, source: fromAI ? "ai" : "manual" })).then((r) => {
              if (r.ok) {
                setText("");
                setFromAI(false);
              }
            })
          }
        >
          {save.pending && <Loader2 className="animate-spin" />} Save response
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Responses are never sent automatically. Copy and send them through your own channel.</p>
    </div>
  );
}
