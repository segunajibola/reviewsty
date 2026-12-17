import type { Metadata } from "next";
import Link from "next/link";
import { Megaphone } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/request";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, PageHeader, Section } from "@/components/app/bits";
import { QrMaterials } from "./qr-materials";
import { TemplateLibrary } from "./templates";

export const metadata: Metadata = { title: "Get more reviews" };

export default async function PromotePage() {
  const ws = await requireWorkspace();
  const supabase = await createClient();
  const [{ data: campaignRows }, { count: shared }] = await Promise.all([
    supabase.from("campaigns").select("id, name, slug, status").eq("business_id", ws.business.id).order("created_at", { ascending: false }),
    supabase.from("review_shares").select("id", { count: "exact", head: true }).eq("business_id", ws.business.id).is("revoked_at", null),
  ]);
  const campaigns = (campaignRows ?? []) as { id: string; name: string; slug: string; status: string }[];
  const origin = await siteOrigin();

  return (
    <>
      <PageHeader title="Get more reviews" description="Printable QR codes, ready-to-send messages and shareable review cards. Everything links to your real feedback page." />
      {campaigns.length === 0 ? (
        <EmptyState icon={Megaphone} title="Create a feedback page first" description="Your QR codes and messages link to a feedback page." action={<Link href="/campaigns/new" className={buttonVariants()}>Create one</Link>} />
      ) : (
        <div className="grid gap-6">
          <Section title="QR posters and stickers" description="Print and place where customers can see them: counter, tables, receipts, packaging.">
            <QrMaterials campaigns={campaigns.map((c) => ({ id: c.id, name: c.name, paused: c.status !== "active" }))} />
          </Section>
          <div id="templates" className="scroll-mt-20">
            <Section title="Message templates" description="Copy a message, or open it straight in WhatsApp, SMS or email. You send it yourself.">
              <TemplateLibrary businessName={ws.business.name} campaigns={campaigns.map((c) => ({ id: c.id, name: c.name, url: `${origin}/r/${c.slug}` }))} />
            </Section>
          </div>
          <Section title="Review cards for social media" description="Turn reviews customers agreed to share into branded images for Instagram, WhatsApp Status and more.">
            <div className="grid gap-2 text-sm">
              <p>
                {shared ? `You have ${shared} shared review${shared === 1 ? "" : "s"}.` : "You haven't shared any reviews yet."} Open a review where the customer agreed to sharing, choose
                <strong> Share publicly</strong>, then pick a design (Classic, Bold or Minimal) and a size (Square, Story or Wide).
              </p>
              <div className="flex flex-wrap gap-2">
                <Link href="/reviews?sentiment=positive" className={buttonVariants({ size: "sm", variant: "outline" })}>Find positive reviews</Link>
                <Link href="/settings/widget" className={buttonVariants({ size: "sm", variant: "ghost" })}>Show reviews on your website</Link>
              </div>
            </div>
          </Section>
        </div>
      )}
    </>
  );
}
