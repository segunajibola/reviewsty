import type { Metadata } from "next";
import { requireWorkspace } from "@/lib/auth";
import { updateBusiness } from "@/app/actions/business";
import { BusinessForm } from "@/components/app/business-form";
import { Section } from "@/components/app/bits";

export const metadata: Metadata = { title: "Business profile" };

export default async function BusinessSettingsPage() {
  const ws = await requireWorkspace();
  const b = ws.business;
  return (
    <Section title="Business profile" description={ws.isManager ? "Shown on your review pages and used to tailor AI advice." : "Only the owner or an admin can edit this."} className="max-w-2xl">
      <BusinessForm
        action={updateBusiness}
        submitLabel="Save changes"
        disabled={!ws.isManager}
        defaults={{ name: b.name, business_type: b.business_type as never, industry: b.industry, description: b.description ?? "", website: b.website ?? "", location: b.location ?? "", contact_email: b.contact_email ?? "", contact_phone: b.contact_phone ?? "" }}
      />
    </Section>
  );
}
