import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = { title: "Setup required" };
export const dynamic = "force-dynamic";

/** Shown instead of a crash when the app runs without Supabase credentials. */
export default function SetupPage() {
  if (isSupabaseConfigured) redirect("/dashboard");
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <h1 className="text-2xl font-semibold">{siteConfig.name} needs a database</h1>
      <p className="mt-3 text-muted-foreground">
        This server has no Supabase credentials yet, so sign-in and the dashboard are unavailable.
      </p>
      <ol className="mt-6 list-decimal space-y-2 pl-5 text-sm">
        <li>Create a Supabase project and apply the migrations in <code>supabase/migrations</code>.</li>
        <li>Copy <code>.env.example</code> to <code>.env.local</code> and set <code>NEXT_PUBLIC_SUPABASE_URL</code>, <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> and <code>SUPABASE_SERVICE_ROLE_KEY</code>.</li>
        <li>Restart the server.</li>
      </ol>
      <p className="mt-6 text-sm text-muted-foreground">Full steps are in the project README.</p>
    </main>
  );
}
