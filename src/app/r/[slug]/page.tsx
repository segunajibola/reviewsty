import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadPublicCampaign } from "@/lib/public-campaign";
import { logoUrl } from "@/lib/env";
import Link from "next/link";
import { LANGUAGES, parseLanguage, publicDict } from "@/lib/i18n/public";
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
  const lang = parseLanguage(sp.lang);
  const t = publicDict(lang);
  // Light version: no images, no chat assistant, no voice notes. Just the form.
  const lite = sp.lite === "1";
  const accent = c.brand_color ?? undefined;
  const logo = lite ? null : logoUrl(c.logo_path);
  const href = (params: { lang?: string; lite?: boolean }) => {
    const q = new URLSearchParams();
    if (source !== "link") q.set("s", source);
    const l = params.lang ?? lang;
    if (l !== "en") q.set("lang", l);
    if (params.lite ?? lite) q.set("lite", "1");
    const qs = q.toString();
    return `/r/${c.slug}${qs ? "?" + qs : ""}`;
  };

  return (
    <Shell accent={accent} lang={lang}>
      <nav aria-label={t.language} className="-mt-1 mb-4 flex flex-wrap justify-center gap-1 text-xs">
        {LANGUAGES.map((l) => (
          <Link
            key={l.code}
            href={href({ lang: l.code })}
            hrefLang={l.code}
            aria-current={l.code === lang ? "true" : undefined}
            prefetch={false}
            className={l.code === lang ? "rounded-full bg-foreground px-2.5 py-1 font-medium text-background" : "rounded-full px-2.5 py-1 text-muted-foreground hover:bg-muted"}
          >
            {l.label}
          </Link>
        ))}
      </nav>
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
        <Notice>{t.notAccepting}</Notice>
      ) : c.limit_reached ? (
        <Notice>{t.limitReached(c.business_name)}</Notice>
      ) : (
        <PublicReviewForm
          slug={c.slug}
          businessName={c.business_name}
          source={source}
          askRating={c.ask_rating}
          questions={c.questions}
          conversationEnabled={!lite && c.conversation_enabled && isOpenAIConfigured}
          voiceEnabled={!lite && !!c.voice_enabled && isOpenAIConfigured}
          googleReviewUrl={c.google_review_url ?? null}
          thankYou={c.thank_you_message}
          accent={accent}
          lang={lang}
        />
      )}
      <p className="mt-8 text-center text-xs text-muted-foreground">
        {t.footer(c.business_name)} · Powered by {siteConfig.name}
      </p>
      <p className="mt-2 text-center text-xs">
        <Link href={href({ lite: !lite })} prefetch={false} className="text-muted-foreground underline underline-offset-2">
          {lite ? t.full : t.light}
        </Link>
        <span className="text-muted-foreground"> · </span>
        <Link href="/privacy" target="_blank" prefetch={false} className="text-muted-foreground underline underline-offset-2">
          {t.privacy}
        </Link>
      </p>
    </Shell>
  );
}

function Shell({ children, accent, lang = "en" }: { children: React.ReactNode; accent?: string; lang?: string }) {
  return (
    <div lang={lang} className="min-h-screen bg-muted/40 px-4 py-8 sm:py-12" style={accent ? ({ "--primary": accent, "--ring": accent } as React.CSSProperties) : undefined}>
      <main className="mx-auto w-full max-w-md rounded-2xl border bg-card p-5 shadow-xs sm:p-7">{children}</main>
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border bg-muted/50 px-4 py-6 text-center text-sm">{children}</p>;
}
