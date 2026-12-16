"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Field, SubmitButton, selectClass } from "@/components/form";
import { CopyButton } from "@/components/app/copy-button";
import { createClient } from "@/lib/supabase/browser";
import { useServerAction } from "@/lib/use-server-action";
import { locationSchema, profileSchema } from "@/lib/validation";
import { addLocation, createInvite, setLogoPath, updateBranding, updateProfile } from "@/app/actions/business";
import type { z } from "zod";

export function ProfileForm({ fullName, email }: { fullName: string; email: string }) {
  const form = useForm<z.input<typeof profileSchema>>({ resolver: zodResolver(profileSchema) as never, defaultValues: { full_name: fullName } });
  const { pending, run } = useServerAction();
  return (
    <form className="grid max-w-md gap-4" noValidate onSubmit={form.handleSubmit((v) => run(() => updateProfile(v)))}>
      <Field label="Email" htmlFor="email" hint="Your sign-in email can't be changed here.">
        <Input id="email" value={email} disabled readOnly />
      </Field>
      <Field label="Your name" htmlFor="full_name" error={form.formState.errors.full_name?.message}>
        <Input id="full_name" {...form.register("full_name")} />
      </Field>
      <div><SubmitButton pending={pending}>Save</SubmitButton></div>
    </form>
  );
}

export function BrandingForm({ businessId, brandColor, logo, disabled }: { businessId: string; brandColor: string | null; logo: string | null; disabled?: boolean }) {
  const [color, setColor] = useState(brandColor ?? "#4f46e5");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { pending, run } = useServerAction();

  const upload = async (file: File) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return toast.error("Use a PNG, JPG or WebP image.");
    if (file.size > 1024 * 1024) return toast.error("The logo must be under 1 MB.");
    setUploading(true);
    try {
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${businessId}/logo-${Date.now()}.${ext}`;
      const { error } = await createClient().storage.from("brand-logos").upload(path, file, { contentType: file.type, upsert: false });
      if (error) {
        toast.error("Upload failed. Check that your plan includes custom branding.");
        return;
      }
      await run(() => setLogoPath(path));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <fieldset disabled={disabled} className="grid max-w-md gap-6">
      <div className="grid gap-2">
        <p className="text-sm font-medium">Logo</p>
        <div className="flex items-center gap-4">
          <div className="flex size-16 items-center justify-center overflow-hidden rounded-lg border bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logo ? <img src={logo} alt="Current logo" className="size-full object-contain" /> : <span className="text-xs text-muted-foreground">None</span>}
          </div>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          <Button type="button" variant="outline" size="sm" disabled={uploading || pending} onClick={() => fileRef.current?.click()}>
            {uploading ? <Loader2 className="animate-spin" /> : <Upload />} Upload
          </Button>
          {logo && <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => run(() => setLogoPath(null))}>Remove</Button>}
        </div>
        <p className="text-xs text-muted-foreground">PNG, JPG or WebP, up to 1 MB. Shown on your public review pages.</p>
      </div>
      <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); run(() => updateBranding({ brand_color: color })); }}>
        <label htmlFor="brand_color" className="text-sm font-medium">Brand colour</label>
        <div className="flex items-center gap-2">
          <input type="color" aria-label="Pick colour" value={/^#[0-9a-f]{6}$/i.test(color) ? color : "#4f46e5"} onChange={(e) => setColor(e.target.value)} className="h-9 w-12 cursor-pointer rounded border bg-transparent" />
          <Input id="brand_color" value={color} onChange={(e) => setColor(e.target.value)} className="w-32 font-mono" />
          <SubmitButton pending={pending}>Save colour</SubmitButton>
        </div>
        <p className="text-xs text-muted-foreground">Used for buttons on your review pages. Pick a dark enough colour for white text to stay readable.</p>
      </form>
    </fieldset>
  );
}

export function LocationForm({ disabled }: { disabled?: boolean }) {
  const form = useForm<z.input<typeof locationSchema>>({ resolver: zodResolver(locationSchema) as never, defaultValues: { name: "", address: "" } });
  const { pending, run } = useServerAction();
  return (
    <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" noValidate onSubmit={form.handleSubmit((v) => run(() => addLocation(v), { onSuccess: () => form.reset() }))}>
      <fieldset disabled={disabled} className="contents">
        <Field label="Location name" htmlFor="loc_name" error={form.formState.errors.name?.message}><Input id="loc_name" placeholder="Lekki branch" {...form.register("name")} /></Field>
        <Field label="Address" htmlFor="loc_addr" optional><Input id="loc_addr" {...form.register("address")} /></Field>
        <SubmitButton pending={pending}>Add location</SubmitButton>
      </fieldset>
    </form>
  );
}

export function InviteCreator({ disabled }: { disabled?: boolean }) {
  const [role, setRole] = useState<"member" | "admin">("member");
  const [note, setNote] = useState("");
  const [url, setUrl] = useState<string | null>(null);
  const { pending, run } = useServerAction();
  return (
    <div className="grid gap-3">
      <form className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); run(() => createInvite(role, note), { onSuccess: (r) => { setUrl(r.data?.url ?? null); setNote(""); } }); }}>
        <fieldset disabled={disabled} className="contents">
          <Field label="Who is this for?" htmlFor="inv_note" optional><Input id="inv_note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Tolu, front desk" maxLength={120} /></Field>
          <Field label="Role" htmlFor="inv_role">
            <select id="inv_role" className={selectClass} value={role} onChange={(e) => setRole(e.target.value as "member" | "admin")}>
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>
          </Field>
          <SubmitButton pending={pending}>Create invite link</SubmitButton>
        </fieldset>
      </form>
      {url && (
        <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-2">
          <code className="min-w-0 flex-1 truncate text-xs">{url}</code>
          <CopyButton text={url} />
        </div>
      )}
      <p className="text-xs text-muted-foreground">Send the link yourself (WhatsApp, email…). It works once and expires after 14 days. Admins can manage campaigns, settings and billing; members can view and work on reviews and plans.</p>
    </div>
  );
}
