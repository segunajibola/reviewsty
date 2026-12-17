"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ACTIVE_BUSINESS_COOKIE, requireUser, requireWorkspace } from "@/lib/auth";
import { checkFeature, checkManager } from "@/lib/entitlements";
import { friendlyDbError, type ActionState } from "@/lib/action";
import { brandingSchema, businessSchema, fieldErrors, locationSchema, profileSchema } from "@/lib/validation";
import { siteOrigin } from "@/lib/request";
import { DEFAULT_QUESTIONS } from "@/lib/constants";

export async function createBusiness(input: unknown): Promise<ActionState> {
  await requireUser("/onboarding");
  const parsed = businessSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const b = parsed.data;
  const supabase = await createClient();
  const { data: businessId, error } = await supabase.rpc("create_business", {
    p_name: b.name,
    p_business_type: b.business_type,
    p_industry: b.industry,
    p_description: b.description,
    p_website: b.website ?? null,
    p_location: b.location ?? null,
    p_contact_email: b.contact_email ?? null,
    p_contact_phone: b.contact_phone ?? null,
  });
  if (error || !businessId) return { error: friendlyDbError(error, "We couldn't create your workspace. Please try again.") };
  await recordReferralFromCookie(String(businessId));

  // Starter campaign with the default questions so the owner can share a link right away.
  const { data: camp } = await supabase
    .from("campaigns")
    .insert({ business_id: businessId, name: "General feedback", purpose: "general", description: `We'd love to hear about your experience with ${b.name}.` })
    .select("id")
    .single();
  if (camp) {
    await supabase.from("campaign_questions").insert(
      DEFAULT_QUESTIONS.map((q, i) => ({ campaign_id: camp.id, business_id: businessId, position: i, prompt: q.prompt, kind: q.kind, required: q.required })),
    );
  }
  (await cookies()).set(ACTIVE_BUSINESS_COOKIE, String(businessId), { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  redirect(camp ? `/campaigns/${camp.id}?welcome=1` : "/dashboard");
}

/**
 * Records "who referred this business" from the /register?ref= cookie. Only a
 * record: the referral qualifies after a real verified payment, and rewards are
 * applied by a platform admin. Self-referrals are stored as rejected in SQL.
 */
async function recordReferralFromCookie(businessId: string) {
  const jar = await cookies();
  const code = jar.get("rv_ref")?.value;
  if (!code) return;
  jar.delete("rv_ref");
  if (!/^[A-Z0-9]{6,12}$/.test(code)) return;
  try {
    const { error } = await createAdminClient().rpc("record_referral" as never, { p_code: code, p_referred: businessId } as never);
    if (error) console.error("[referral] not recorded", error.message);
  } catch (e) {
    console.error("[referral] not recorded", e instanceof Error ? e.message : e);
  }
}

export async function updateBusiness(input: unknown): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws);
  if (denied) return denied;
  const parsed = businessSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const b = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("businesses")
    .update({
      name: b.name, business_type: b.business_type, industry: b.industry, description: b.description,
      website: b.website ?? null, location: b.location ?? null, contact_email: b.contact_email ?? null, contact_phone: b.contact_phone ?? null,
    })
    .eq("id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Business profile saved." };
}

export async function switchBusiness(businessId: string) {
  const ws = await requireWorkspace();
  if (!ws.memberships.some((m) => m.business_id === businessId)) return;
  (await cookies()).set(ACTIVE_BUSINESS_COOKIE, businessId, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  redirect("/dashboard");
}

export async function updateProfile(input: unknown): Promise<ActionState> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ full_name: parsed.data.full_name }).eq("id", user.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile saved." };
}

// ----------------------------------------------------------------- branding (Business plan)
export async function updateBranding(input: unknown): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws) ?? checkFeature(ws, "branding");
  if (denied) return denied;
  const parsed = brandingSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("businesses").update({ brand_color: parsed.data.brand_color ?? null }).eq("id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  return { ok: true, message: "Branding saved." };
}

/** Called after the browser uploaded a logo to storage (RLS-checked upload). */
export async function setLogoPath(path: string | null): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws) ?? checkFeature(ws, "branding");
  if (denied) return denied;
  if (path && !new RegExp(`^${ws.business.id}/logo-\\d+\\.(png|jpe?g|webp)$`).test(path)) return { error: "Invalid file path." };
  const supabase = await createClient();
  const { error } = await supabase.from("businesses").update({ logo_path: path }).eq("id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  return { ok: true, message: path ? "Logo updated." : "Logo removed." };
}

// ----------------------------------------------------------------- locations
export async function addLocation(input: unknown): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws);
  if (denied) return denied;
  const parsed = locationSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("business_locations").insert({ business_id: ws.business.id, name: parsed.data.name, address: parsed.data.address ?? null });
  if (error) return { error: friendlyDbError(error), upgrade: /plan allows/i.test(error.message) };
  return { ok: true, message: "Location added." };
}

export async function deleteLocation(id: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws);
  if (denied) return denied;
  const supabase = await createClient();
  const { error } = await supabase.from("business_locations").delete().eq("id", id).eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  return { ok: true, message: "Location removed." };
}

// ----------------------------------------------------------------- team (Business plan)
export async function createInvite(role: "admin" | "member", note?: string): Promise<ActionState<{ url: string }>> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws) ?? checkFeature(ws, "team");
  if (denied) return denied;
  if (!["admin", "member"].includes(role)) return { error: "Choose a role." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("business_invitations")
    .insert({ business_id: ws.business.id, role, note: note?.slice(0, 120) || null })
    .select("token")
    .single();
  if (error || !data) return { error: friendlyDbError(error) };
  return { ok: true, message: "Invite link created.", data: { url: `${await siteOrigin()}/invite/${data.token}` } };
}

export async function revokeInvite(id: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws);
  if (denied) return denied;
  const supabase = await createClient();
  const { error } = await supabase.from("business_invitations").delete().eq("id", id).eq("business_id", ws.business.id);
  if (error) return { error: friendlyDbError(error) };
  return { ok: true, message: "Invitation revoked." };
}

export async function removeMember(userId: string): Promise<ActionState> {
  const ws = await requireWorkspace();
  const denied = checkManager(ws);
  if (denied) return denied;
  const supabase = await createClient();
  const { data, error } = await supabase.from("business_members").delete().eq("business_id", ws.business.id).eq("user_id", userId).select("user_id");
  if (error) return { error: friendlyDbError(error) };
  if (!data?.length) return { error: "That member can't be removed." };
  return { ok: true, message: "Member removed." };
}

export async function acceptInvite(token: string): Promise<ActionState> {
  await requireUser(`/invite/${token}`);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_invitation", { p_token: token });
  if (error || !data) return { error: friendlyDbError(error, "This invitation link is invalid or has expired.") };
  (await cookies()).set(ACTIVE_BUSINESS_COOKIE, String(data), { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  redirect("/dashboard");
}
