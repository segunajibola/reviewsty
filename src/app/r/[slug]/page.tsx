import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadPublicCampaign } from "@/lib/public-campaign";
import { logoUrl } from "@/lib/env";
import { openerFor } from "@/lib/ai/prompts";
import { isOpenAIConfigured, isServiceRoleConfigured } from "@/lib/server-env";
import { siteConfig } from "@/config/site";
import { PublicReviewForm } from "./review-form";

export async function generateMetadata({ params }: PageProps<"/r/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const c = isServiceRoleConfigured ? await loadPublicCampaign(slug).catch(() => null) : null;
  return { title: c ? `Feedback for ${c.business_name}` : "Feedback", robots: { index: false, follow: false } };
}

/**
 * Public, no-login review page. Only display-safe fields are passed to the
 * browser (no business id, plan, usage or internal data).
 */
export default async function PublicReviewPage({ params, searchParams }: PageProps<"/r/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  if (!isServiceRoleConfigured) {
    return <Shell><p className="text-sm text-muted-foreground">This feedback page is not available yet (server not configured).</p></Shell>;
  }
  const c = await loadPublicCampaign(slug);
  if (!c) notFound();

  const source = sp.s === "qr" || sp.s === "whatsapp" ? sp.s : "link";
  const accent = c.brand_color ?? undefined;
  const logo = logoUrl(c.logo_path);

  return (
    <Shell accent={accent}>
      <header className="mb-6 text-center">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" className="mx-auto mb-3 h-12 w-auto max-w-40 object-contain" />
        ) : (
          <div className="mx-auto mb-3 grid size-11 place-items-center rounded-full text-base font-semibold text-white" style={{ background: accent ?? "var(--primary)" }}>
            {c.business_name.slice(0, 1).toUpperCase()}
          </div>
        )}
        <p className="text-sm text-muted-foreground">{c.business_name}</p>
        <h1 className="mt-0.5 text-xl font-semibold tracking-tight">{c.title}</h1>
        {c.description && <p className="mt-2 text-sm text-muted-foreground">{c.description}</p>}
      </header>

      {!c.accepting ? (
        <Notice>This feedback page isn&apos;t accepting responses right now. Thank you for your interest.</Notice>
      ) : c.limit_reached ? (
        <Notice>{c.business_name} isn&apos;t accepting more feedback this month. Please try again next month.</Notice>
      ) : (
        <PublicReviewForm
          slug={c.slug}
          businessName={c.business_name}
          source={source}
          askRating={c.ask_rating}
          questions={c.questions}
          conversationEnabled={c.conversation_enabled && isOpenAIConfigured}
          opener={openerFor(c.business_name)}
          thankYou={c.thank_you_message}
          accent={accent}
        />
      )}
      <p className="mt-8 text-center text-xs text-muted-foreground">
        Your feedback goes privately to {c.business_name}. It&apos;s only shared publicly if you tick the box above. · Powered by {siteConfig.name}
      </p>
    </Shell>
  );
}

function Shell({ children, accent }: { children: React.ReactNode; accent?: string }) {
  return (
    <div className="min-h-screen bg-muted/40 px-4 py-8 sm:py-12" style={accent ? ({ "--primary": accent, "--ring": accent } as React.CSSProperties) : undefined}>
      <main className="mx-auto w-full max-w-md rounded-2xl border bg-card p-5 shadow-xs sm:p-7">{children}</main>
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border bg-muted/50 px-4 py-6 text-center text-sm">{children}</p>;
}
