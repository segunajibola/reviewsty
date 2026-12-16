import Link from "next/link";
import { BarChart3, Check, ClipboardList, GraduationCap, Lightbulb, MessageSquareText, QrCode, ShieldCheck } from "lucide-react";
import { siteConfig } from "@/config/site";
import { getUser } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { FEATURES, formatNaira, type FeatureKey } from "@/lib/plans";
import { buttonVariants } from "@/components/ui/button";
import type { SubscriptionPlan } from "@/types/db";

/** Shown only if the database can't be reached; mirrors the seeded plans. */
const STATIC_PLANS: Pick<SubscriptionPlan, "code" | "name" | "price_kobo" | "review_limit" | "campaign_limit" | "features">[] = [
  { code: "free", name: "Free", price_kobo: 0, review_limit: 30, campaign_limit: 1, features: ["basic_analytics"] },
  { code: "pro", name: "Pro", price_kobo: 500000, review_limit: 500, campaign_limit: null, features: ["ai_conversation", "ai_analysis", "insights", "recommendations", "learning", "improvement_plans", "testimonials", "export"] },
  { code: "business", name: "Business", price_kobo: 1500000, review_limit: 2000, campaign_limit: null, features: ["advanced_insights", "scorecard", "trends", "branding", "team", "locations", "priority_support"] },
];

const STEPS = [
  { icon: QrCode, title: "Collect", body: "Create a campaign and share its link, QR code or WhatsApp message. Customers answer on their phone with no app or login." },
  { icon: MessageSquareText, title: "Understand", body: "AI reads each review for sentiment, topics, complaints and compliments, and asks short follow-up questions when customers chat." },
  { icon: Lightbulb, title: "Decide", body: "Recurring problems become insights backed by real review counts and quotes, never a single review passed off as a trend." },
  { icon: ClipboardList, title: "Improve", body: "Turn a recommendation into a plan with tasks, then watch your scorecard change as new feedback arrives." },
];

async function loadPlans() {
  if (!isSupabaseConfigured) return STATIC_PLANS;
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("subscription_plans").select("code, name, price_kobo, review_limit, campaign_limit, features").eq("is_active", true).order("sort_order");
    return data?.length ? (data as typeof STATIC_PLANS) : STATIC_PLANS;
  } catch {
    return STATIC_PLANS;
  }
}

export default async function Home() {
  const [user, plans] = await Promise.all([isSupabaseConfigured ? getUser() : Promise.resolve(null), loadPlans()]);
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="grid size-7 place-items-center rounded-md bg-primary text-xs font-bold text-primary-foreground">R</span>
          {siteConfig.name}
        </Link>
        <nav className="flex items-center gap-2">
          <a href="#pricing" className="hidden px-2 text-sm text-muted-foreground hover:text-foreground sm:block">Pricing</a>
          {user ? (
            <Link href="/dashboard" className={buttonVariants({ size: "sm" })}>Open dashboard</Link>
          ) : (
            <>
              <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>Log in</Link>
              <Link href="/register" className={buttonVariants({ size: "sm" })}>Start free</Link>
            </>
          )}
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-3xl px-4 pb-16 pt-14 text-center sm:pt-20">
          <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">{siteConfig.tagline}</h1>
          <p className="mx-auto mt-5 max-w-2xl text-pretty text-lg text-muted-foreground">{siteConfig.description}</p>
          <div className="mt-8 flex justify-center gap-3">
            <Link href={user ? "/dashboard" : "/register"} className={buttonVariants({ size: "lg" })}>{user ? "Go to dashboard" : "Start free, no card needed"}</Link>
            <a href="#how" className={buttonVariants({ size: "lg", variant: "outline" })}>How it works</a>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">Built for small businesses, freelancers and service providers.</p>
        </section>

        <section id="how" className="border-y bg-muted/30">
          <div className="mx-auto grid max-w-6xl gap-6 px-4 py-16 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <div key={s.title}>
                <div className="flex items-center gap-2"><s.icon className="size-5 text-primary" /><span className="text-xs font-medium text-muted-foreground">Step {i + 1}</span></div>
                <h2 className="mt-2 font-semibold">{s.title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-8 px-4 py-16 md:grid-cols-3">
          <div><ShieldCheck className="size-5 text-primary" /><h2 className="mt-2 font-semibold">Honest by design</h2><p className="mt-1 text-sm text-muted-foreground">No invented reviews, testimonials or statistics. AI suggestions are clearly labelled and every insight links to the reviews behind it.</p></div>
          <div><BarChart3 className="size-5 text-primary" /><h2 className="mt-2 font-semibold">Numbers you can trust</h2><p className="mt-1 text-sm text-muted-foreground">Only real submissions count. Link visits and QR scans never count as reviews, and scores wait for enough data.</p></div>
          <div><GraduationCap className="size-5 text-primary" /><h2 className="mt-2 font-semibold">Learn as you improve</h2><p className="mt-1 text-sm text-muted-foreground">Practical guides, book picks and search suggestions matched to the problems your customers actually raise.</p></div>
        </section>

        <section id="pricing" className="border-t bg-muted/30">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <h2 className="text-center text-2xl font-semibold tracking-tight">Simple monthly pricing</h2>
            <p className="mt-2 text-center text-sm text-muted-foreground">Start free. Upgrade when you need more reviews or AI features. Prices in Naira.</p>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {plans.map((p, idx) => (
                <div key={p.code} className="flex flex-col rounded-xl border bg-card p-6">
                  <h3 className="font-semibold">{p.name}</h3>
                  <p className="mt-2 text-3xl font-semibold">{p.price_kobo ? formatNaira(p.price_kobo) : "₦0"}<span className="text-sm font-normal text-muted-foreground"> / month</span></p>
                  <ul className="mt-4 grid flex-1 content-start gap-1.5 text-sm">
                    {idx > 0 && <li className="text-muted-foreground">Everything in {plans[idx - 1].name}, plus:</li>}
                    <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{p.review_limit.toLocaleString()} reviews per month</li>
                    <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{p.campaign_limit === null ? "Unlimited campaigns" : `${p.campaign_limit} active campaign`}</li>
                    {p.features
                      .filter((f) => f in FEATURES && !(idx > 0 && plans[idx - 1].features.includes(f)))
                      .map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{FEATURES[f as FeatureKey]}</li>)}
                  </ul>
                  <Link href={user ? "/billing" : "/register"} className={buttonVariants({ className: "mt-6", variant: idx === 1 ? "default" : "outline" })}>
                    {p.price_kobo ? `Choose ${p.name}` : "Start free"}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-sm text-muted-foreground">
          <span>© {new Date().getFullYear()} {siteConfig.name}</span>
          {siteConfig.supportEmail && <a href={`mailto:${siteConfig.supportEmail}`} className="hover:text-foreground">{siteConfig.supportEmail}</a>}
        </div>
      </footer>
    </div>
  );
}
