/**
 * Server-side session + workspace context. Every protected page and Server
 * Action calls one of the require*() helpers. Postgres RLS remains the final
 * authority; these give clean redirects and a single place to load the
 * business, role and plan entitlements.
 */
import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import type { Business, Entitlements, MemberRole, Profile } from "@/types/db";
import type { FeatureKey } from "@/lib/plans";

export const ACTIVE_BUSINESS_COOKIE = "il_business";

export interface Workspace {
  userId: string;
  email: string;
  profile: Profile | null;
  business: Business;
  role: MemberRole;
  memberships: { business_id: string; role: MemberRole; name: string }[];
  entitlements: Entitlements;
  can: (feature: FeatureKey) => boolean;
  isManager: boolean; // owner or admin
}

export const getUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

export async function requireUser(next?: string) {
  if (!isSupabaseConfigured) redirect("/setup");
  const user = await getUser();
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  return user;
}

export const getWorkspace = cache(async (): Promise<Workspace | null> => {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();

  const [profileRes, membershipsRes] = await Promise.all([
    supabase.from("profiles").select("id, full_name").eq("id", user.id).maybeSingle(),
    supabase
      .from("business_members")
      .select("business_id, role, created_at, business:businesses(*)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
  ]);

  type MemberRow = { business_id: string; role: MemberRole; business: Business | null };
  const rows = ((membershipsRes.data ?? []) as unknown as MemberRow[]).filter((m) => m.business);
  if (!rows.length) return null;

  const preferred = (await cookies()).get(ACTIVE_BUSINESS_COOKIE)?.value;
  const current =
    rows.find((m) => m.business_id === preferred) ?? rows.find((m) => m.role === "owner") ?? rows[0];

  const { data: ent, error } = await supabase.rpc("business_entitlements", { p_business: current.business_id });
  if (error || !ent) throw new Error("Could not load plan details. Have the database migrations been applied?");
  const entitlements = ent as Entitlements;

  return {
    userId: user.id,
    email: user.email ?? "",
    profile: (profileRes.data as Profile | null) ?? null,
    business: current.business!,
    role: current.role,
    memberships: rows.map((m) => ({ business_id: m.business_id, role: m.role, name: m.business!.name })),
    entitlements,
    can: (feature) => entitlements.features.includes(feature),
    isManager: current.role === "owner" || current.role === "admin",
  };
});

/** Signed in AND has a business workspace (otherwise -> onboarding). */
export async function requireWorkspace(next?: string): Promise<Workspace> {
  await requireUser(next);
  const ws = await getWorkspace();
  if (!ws) redirect("/onboarding");
  return ws;
}

export async function requireManager(): Promise<Workspace> {
  const ws = await requireWorkspace();
  if (!ws.isManager) redirect("/dashboard?denied=role");
  return ws;
}

/**
 * True once migration 20261218000001_growth_features has been applied
 * (businesses are loaded with select *, so new columns appear automatically).
 * Pages for the new features show a clear notice instead of failing before then.
 */
export function growthReady(ws: Workspace) {
  return typeof ws.business.widget_token === "string";
}
