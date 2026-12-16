import type { Metadata } from "next";
import { requireWorkspace } from "@/lib/auth";
import { logoUrl } from "@/lib/env";
import { Section, UpgradeCard } from "@/components/app/bits";
import { BrandingForm } from "@/components/app/settings-forms";

export const metadata: Metadata = { title: "Branding" };

export default async function BrandingPage() {
  const ws = await requireWorkspace();
  if (!ws.can("branding")) return <UpgradeCard feature="branding" />;
  return (
    <Section title="Branding" description="Your logo and colour on public review pages." className="max-w-2xl">
      <BrandingForm businessId={ws.business.id} brandColor={ws.business.brand_color} logo={logoUrl(ws.business.logo_path)} disabled={!ws.isManager} />
    </Section>
  );
}
