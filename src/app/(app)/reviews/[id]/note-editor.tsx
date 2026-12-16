"use client";

import { useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useServerAction } from "@/lib/use-server-action";
import { updateReviewNote } from "@/app/actions/reviews";

export function NoteEditor({ reviewId, initial }: { reviewId: string; initial: string }) {
  const [note, setNote] = useState(initial);
  const { pending, run } = useServerAction();
  return (
    <div className="grid gap-2">
      <Textarea aria-label="Internal note" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Only your team sees this." />
      <div>
        <Button size="sm" variant="outline" disabled={pending || note === initial} onClick={() => run(() => updateReviewNote(reviewId, note))}>Save note</Button>
      </div>
    </div>
  );
}
