import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser, getWorkspace } from "@/lib/auth";
import { siteConfig } from "@/config/site";
import { BusinessForm } from "@/components/app/business-form";
import { createBusiness } from "@/app/actions/business";

export const metadata: Metadata = { title: "Set up your business" };

export default async function OnboardingPage() {
  await requireUser("/onboarding");
  if (await getWorkspace()) redirect("/dashboard");
  return (
    <div className="min-h-screen bg-muted/40 px-4 py-10">
      <div className="mx-auto max-w-xl">
        <p className="text-sm font-medium text-primary">{siteConfig.name} · Step 1 of 2</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Tell us about your business</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          This sets up your workspace. Next, we&apos;ll create your first feedback link so you can start collecting reviews right away.
        </p>
        <div className="mt-6 rounded-xl border bg-card p-6">
          <BusinessForm action={createBusiness} submitLabel="Create workspace" />
        </div>
      </div>
    </div>
  );
}
