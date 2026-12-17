"use client";

import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useServerAction } from "@/lib/use-server-action";
import { addStaffMember, resolveComplaint, saveGoogleReviewUrl } from "@/app/actions/growth";

export function GoogleLinkForm({ initial, disabled }: { initial: string; disabled?: boolean }) {
  const [url, setUrl] = useState(initial);
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid max-w-xl gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveGoogleReviewUrl(url));
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="google_url">Google review link</Label>
        <Input
          id="google_url"
          type="url"
          inputMode="url"
          placeholder="https://g.page/r/…/review"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={disabled}
          maxLength={500}
        />
        <p className="text-xs text-muted-foreground">Leave empty and save to remove the button.</p>
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending || disabled}>
          {pending && <Loader2 className="animate-spin" />} Save
        </Button>
        {url && (
          <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center px-2 text-sm underline underline-offset-2">
            Test the link
          </a>
        )}
      </div>
    </form>
  );
}

export function StaffForm({ disabled }: { disabled?: boolean }) {
  const [name, setName] = useState("");
  const [aliases, setAliases] = useState("");
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      onSubmit={async (e) => {
        e.preventDefault();
        const res = await run(() =>
          addStaffMember({ name, aliases: aliases.split(",").map((a) => a.trim()).filter(Boolean) }),
        );
        if (res.ok) {
          setName("");
          setAliases("");
        }
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="staff_name">Name customers use</Label>
        <Input id="staff_name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tunde" maxLength={60} disabled={disabled} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="staff_aliases">Other spellings (optional)</Label>
        <Input id="staff_aliases" value={aliases} onChange={(e) => setAliases(e.target.value)} placeholder="e.g. Tee, Mr Tunde" disabled={disabled} />
      </div>
      <Button type="submit" disabled={pending || disabled || name.trim().length < 2}>
        {pending ? <Loader2 className="animate-spin" /> : <Plus />} Add
      </Button>
    </form>
  );
}

export function ResolveForm({ reviewId }: { reviewId: string }) {
  const [note, setNote] = useState("");
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => resolveComplaint(reviewId, note));
      }}
    >
      <Label htmlFor="resolution_note">What did you do? (optional, only your team sees this)</Label>
      <Textarea id="resolution_note" rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Called the customer, apologised and replaced the order." />
      <div>
        <Button type="submit" size="sm" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />} Mark as resolved
        </Button>
      </div>
    </form>
  );
}
