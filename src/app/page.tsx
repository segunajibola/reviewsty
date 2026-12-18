import Link from "next/link";
import {
  BarChart3, BookOpen, Check, ChevronDown, ClipboardList, HeartHandshake, Lightbulb, MessageCircle, MessageSquareReply,
  QrCode, Scissors, Share2, ShieldCheck, ShoppingBag, Star, Stethoscope, UtensilsCrossed, Wrench,
} from "lucide-react";
import { siteConfig } from "@/config/site";
import { getUser } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { FEATURES, formatNaira, type FeatureKey } from "@/lib/plans";
import { annualPriceKobo } from "@/lib/billing/periods";
import { buttonVariants } from "@/components/ui/button";
import type { SubscriptionPlan } from "@/types/db";
import { LogoMark } from "@/components/brand-logo";

type PlanCard = Pick<SubscriptionPlan, "code" | "name" | "price_kobo" | "review_limit" | "campaign_limit" | "features"> & { annual_price_kobo?: number | null };

/** Shown only if the database can't be reached; mirrors the seeded plans. */
const STATIC_PLANS: PlanCard[] = [
  { code: "free", name: "Free", price_kobo: 0, review_limit: 30, campaign_limit: 1, features: ["basic_analytics", "review_sharing"] },
  { code: "pro", name: "Pro", price_kobo: 500000, annual_price_kobo: 5000000, review_limit: 300, campaign_limit: null, features: ["basic_analytics", "review_sharing", "ai_conversation", "ai_analysis", "ai_responses", "insights", "recommendations", "learning", "improvement_plans", "testimonials", "export"] },
  { code: "business", name: "Business", price_kobo: 1500000, annual_price_kobo: 15000000, review_limit: 1000, campaign_limit: null, features: ["basic_analytics", "review_sharing", "ai_conversation", "ai_analysis", "ai_responses", "insights", "recommendations", "learning", "improvement_plans", "testimonials", "export", "scorecard", "trends", "branding", "team", "locations", "priority_support"] },
];

/** Everyday wording for plan features on the public page. */
const PLAIN: Partial<Record<FeatureKey, string>> = {
  basic_analytics: "Simple charts of your feedback",
  review_sharing: "Share good reviews on WhatsApp, Instagram and more",
  ai_conversation: "Friendly chat that asks customers a few follow-up questions",
  ai_analysis: "Good and bad feedback sorted for you automatically",
  ai_summaries: "A short summary of every review",
  ai_responses: "Suggested replies you can edit and send",
  insights: "See the problems customers mention most",
  recommendations: "Step-by-step tips to fix them",
  learning: "Short guides to help you improve",
  improvement_plans: "To-do lists to track your fixes",
  testimonials: "Turn kind words into testimonials, with approval",
  export: "Download your reviews (opens in Excel)",
  advanced_analytics: "Top complaints and compliments at a glance",
  advanced_insights: "More detailed reports",
  scorecard: "A score for each part of your business",
  trends: "Month-by-month progress",
  branding: "Your logo and colours on your feedback page",
  team: "Add your staff (up to 10)",
  locations: "Manage several branches (up to 10)",
  priority_support: "Faster help from our team",
};

const WHO = [
  { icon: UtensilsCrossed, label: "Restaurants & food vendors" },
  { icon: Scissors, label: "Salons, barbers & spas" },
  { icon: ShoppingBag, label: "Shops & boutiques" },
  { icon: Wrench, label: "Artisans & repair services" },
  { icon: Stethoscope, label: "Clinics & pharmacies" },
  { icon: HeartHandshake, label: "Freelancers & event planners" },
];

const STEPS = [
  { icon: QrCode, title: "Share your feedback link", body: "Sign up and you get your own feedback page. Share the link on WhatsApp, or print the QR code and place it on your counter, receipts or delivery bags." },
  { icon: MessageCircle, title: "Customers tell you how it went", body: "They open it on their phone, tap a star rating and write a few words. No app to download and no account to create. It takes about a minute." },
  { icon: Lightbulb, title: "See what matters most", body: "Reviewsty reads every response and groups them: what customers love, and what keeps coming up as a problem, with the real comments behind it." },
  { icon: ClipboardList, title: "Fix it and watch things improve", body: "Get simple, practical steps for each problem, turn them into a to-do list, and see your ratings change as new feedback comes in." },
];

const FEATURE_LIST = [
  { icon: QrCode, title: "Link, QR code or WhatsApp", body: "One feedback page you can share anywhere. Download the QR code in one tap." },
  { icon: MessageCircle, title: "Chat or quick form", body: "Customers can answer a short form or chat. The chat asks a couple of follow-up questions so you get the full story." },
  { icon: BarChart3, title: "Clear, simple reports", body: "See how many reviews you got, your average rating and how customers feel, month by month." },
  { icon: Lightbulb, title: "Problems you can act on", body: "Repeated complaints are grouped together so you know what to fix first, not just a pile of comments." },
  { icon: MessageSquareReply, title: "Reply suggestions", body: "Get a polite reply drafted for any review. Edit it and send it yourself on WhatsApp or by text." },
  { icon: Share2, title: "Show off good reviews", body: "Turn a happy customer's words into a neat image for your WhatsApp Status, Instagram or Facebook." },
  { icon: ClipboardList, title: "To-do lists for fixes", body: "Turn each problem into a plan with tasks, deadlines and who is responsible." },
  { icon: BookOpen, title: "Learn as you grow", body: "Short, practical guides on customer service, pricing, delivery and more, matched to what your customers say." },
];

const FAQ = [
  { q: "Do my customers need to download an app or create an account?", a: "No. They open your link or scan your QR code and answer on their phone's browser. It takes about a minute." },
  { q: "Does a QR scan or link click count as a review?", a: "No. Only feedback a customer actually sends counts towards your monthly allowance. Scans and visits are shown separately so you can see how many people opened your page." },
  { q: "What happens when I reach my monthly limit?", a: "Your page stops accepting new feedback until the next month starts, and you can upgrade at any time to continue straight away. You never lose the reviews you already have." },
  { q: "Will you post my customers' reviews online?", a: "Never on your behalf. You decide what to share, and only reviews where the customer ticked “you may share my feedback” can be shared. We only show their first name, or no name at all." },
  { q: "Will you make up reviews or ratings for my business?", a: "No. Every review, rating and number in Reviewsty comes from real customers. Suggestions are clearly marked as suggestions, and each problem links to the actual comments behind it." },
  { q: "How do I pay, and can I cancel?", a: "Plans are paid monthly in Naira. You can cancel or switch plans whenever you like; you keep your paid features until the end of the month you paid for." },
  { q: "Is it only for big businesses?", a: "Not at all. Reviewsty works for one-person services, shops and busy restaurants alike. The Free plan is enough to start getting useful feedback today." },
];

async function loadPlans(): Promise<PlanCard[]> {
  if (!isSupabaseConfigured) return STATIC_PLANS;
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("subscription_plans").select("code, name, price_kobo, annual_price_kobo, review_limit, campaign_limit, features").eq("is_active", true).order("sort_order");
    return data?.length ? (data as PlanCard[]) : STATIC_PLANS;
  } catch {
    return STATIC_PLANS;
  }
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
      <LogoMark />
      {siteConfig.name}
    </Link>
  );
}

/** Illustration of the customer's feedback page (an example, not real data). */
function PhoneExample() {
  return (
    <div className="relative mx-auto w-full max-w-xs" aria-hidden>
      <div className="rounded-[2rem] border-8 border-foreground/90 bg-card p-5 shadow-xl">
        <p className="text-center text-xs text-muted-foreground">Example</p>
        <p className="mt-2 text-center font-semibold">Your Business Name</p>
        <p className="mt-4 text-sm font-medium">How was your visit today?</p>
        <div className="mt-2 flex justify-center gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={n <= 4 ? "size-7 fill-primary text-primary" : "size-7 text-muted-foreground/40"} />)}
        </div>
        <p className="mt-4 text-sm font-medium">What could we do better?</p>
        <div className="mt-2 h-16 rounded-lg border bg-muted/40 p-2 text-xs text-muted-foreground">Type your answer here…</div>
        <div className="mt-4 rounded-lg bg-primary py-2 text-center text-sm font-medium text-primary-foreground">Send feedback</div>
        <p className="mt-3 text-center text-[11px] text-muted-foreground">No app or account needed</p>
      </div>
    </div>
  );
}

export default async function Home() {
  const [user, plans] = await Promise.all([isSupabaseConfigured ? getUser() : Promise.resolve(null), loadPlans()]);
  const startHref = user ? "/dashboard" : "/register";
  const freeLimit = plans.find((p) => p.price_kobo === 0)?.review_limit ?? 30;

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Logo />
          <nav className="flex items-center gap-1 sm:gap-2">
            <a href="#how" className="hidden px-2 text-sm text-muted-foreground hover:text-foreground md:block">How it works</a>
            <a href="#features" className="hidden px-2 text-sm text-muted-foreground hover:text-foreground md:block">Features</a>
            <a href="#pricing" className="hidden px-2 text-sm text-muted-foreground hover:text-foreground sm:block">Pricing</a>
            <a href="#faq" className="hidden px-2 text-sm text-muted-foreground hover:text-foreground md:block">FAQ</a>
            {user ? (
              <Link href="/dashboard" className={buttonVariants({ size: "sm" })}>Open dashboard</Link>
            ) : (
              <>
                <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>Log in</Link>
                <Link href="/register" className={buttonVariants({ size: "sm" })}>Start free</Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:py-20 lg:grid-cols-[1.2fr_1fr]">
          <div className="text-center lg:text-left">
            <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">Find customers&apos; negative feedback and fix it</h1>
            <p className="mx-auto mt-5 max-w-xl text-pretty text-lg text-muted-foreground lg:mx-0">{siteConfig.description}</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
              <Link href={startHref} className={buttonVariants({ size: "lg" })}>{user ? "Go to dashboard" : "Start free today"}</Link>
              <a href="#how" className={buttonVariants({ size: "lg", variant: "outline" })}>See how it works</a>
            </div>
            <ul className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground lg:justify-start">
              <li className="flex items-center gap-1.5"><Check className="size-4 text-primary" /> Free plan, no card needed</li>
              <li className="flex items-center gap-1.5"><Check className="size-4 text-primary" /> Set up in minutes</li>
              <li className="flex items-center gap-1.5"><Check className="size-4 text-primary" /> Works on any phone</li>
            </ul>
          </div>
          <PhoneExample />
        </section>

        {/* Who it's for */}
        <section className="border-y bg-muted/30">
          <div className="mx-auto max-w-6xl px-4 py-12">
            <h2 className="text-center text-sm font-medium text-muted-foreground">Great for any business that serves customers</h2>
            <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {WHO.map((w) => (
                <li key={w.label} className="flex flex-col items-center gap-2 rounded-xl border bg-card px-3 py-4 text-center text-sm">
                  <w.icon className="size-5 text-primary" />
                  {w.label}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Why */}
        <section className="mx-auto max-w-3xl px-4 py-16 text-center sm:py-20">
          <h2 className="text-balance text-3xl font-semibold tracking-tight">Unhappy customers rarely complain. They just stop coming back.</h2>
          <p className="mx-auto mt-4 max-w-2xl text-pretty text-muted-foreground">
            Most people won&apos;t tell you to your face that the food was cold, the wait was long or the price felt too high.
            Reviewsty gives them an easy, private way to tell you, so you can fix small problems before they cost you customers,
            and know exactly what you&apos;re doing right.
          </p>
        </section>

        {/* How it works */}
        <section id="how" className="scroll-mt-16 border-y bg-muted/30">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
            <h2 className="text-center text-3xl font-semibold tracking-tight">How it works</h2>
            <p className="mt-2 text-center text-muted-foreground">Four simple steps. No technical skills needed.</p>
            <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="rounded-xl border bg-card p-5">
                  <div className="flex items-center gap-3">
                    <span className="grid size-8 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">{i + 1}</span>
                    <s.icon className="size-5 text-primary" />
                  </div>
                  <h3 className="mt-4 font-semibold">{s.title}</h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-16 sm:py-20">
          <h2 className="text-center text-3xl font-semibold tracking-tight">Everything you need to listen and improve</h2>
          <p className="mt-2 text-center text-muted-foreground">Simple tools that save you time and help you make better decisions.</p>
          <div className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURE_LIST.map((f) => (
              <div key={f.title}>
                <div className="grid size-10 place-items-center rounded-lg bg-primary/10"><f.icon className="size-5 text-primary" /></div>
                <h3 className="mt-3 font-semibold">{f.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Honest by design */}
        <section className="border-y bg-muted/30">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 md:grid-cols-[1fr_2fr] md:items-center">
            <div>
              <ShieldCheck className="size-8 text-primary" />
              <h2 className="mt-3 text-2xl font-semibold tracking-tight">Real feedback only. Nothing made up.</h2>
            </div>
            <ul className="grid gap-4 text-sm sm:grid-cols-2">
              <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" /><span><strong>No fake reviews.</strong> Every review comes from a real customer through your page.</span></li>
              <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" /><span><strong>Honest numbers.</strong> Link clicks and QR scans never count as reviews.</span></li>
              <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" /><span><strong>Proof behind every problem.</strong> Each issue links to the real comments that mention it.</span></li>
              <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" /><span><strong>Customer privacy respected.</strong> Reviews are only shared publicly if the customer says yes.</span></li>
            </ul>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-16 sm:py-20">
          <h2 className="text-center text-3xl font-semibold tracking-tight">Simple prices in Naira</h2>
          <p className="mt-2 text-center text-muted-foreground">Start free with {freeLimit} reviews a month. Upgrade only when you need more.</p>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {plans.map((p, idx) => {
              const popular = p.code === "pro";
              const prev = idx > 0 ? plans[idx - 1] : null;
              const extras = p.features.filter((f) => f in FEATURES && !(prev && prev.features.includes(f)));
              return (
                <div key={p.code} className={`relative flex flex-col rounded-2xl border bg-card p-6 ${popular ? "border-primary shadow-md ring-1 ring-primary" : ""}`}>
                  {popular && <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-0.5 text-xs font-medium text-primary-foreground">Most popular</span>}
                  <h3 className="font-semibold">{p.name}</h3>
                  <p className="mt-2 text-3xl font-semibold">{p.price_kobo ? formatNaira(p.price_kobo) : "₦0"}<span className="text-sm font-normal text-muted-foreground"> / month</span></p>
                  {p.price_kobo > 0 && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      or {formatNaira(annualPriceKobo(p))} a year <span className="font-medium text-primary">· 2 months free</span>
                    </p>
                  )}
                  <ul className="mt-5 grid flex-1 content-start gap-2 text-sm">
                    {prev && <li className="text-muted-foreground">Everything in {prev.name}, plus:</li>}
                    <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{p.review_limit.toLocaleString()} reviews every month</li>
                    <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{p.campaign_limit === null ? "As many feedback pages as you need" : `${p.campaign_limit} feedback page`}</li>
                    {extras.map((f) => (
                      <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{PLAIN[f as FeatureKey] ?? FEATURES[f as FeatureKey]}</li>
                    ))}
                  </ul>
                  <Link href={user ? "/billing" : "/register"} className={buttonVariants({ className: "mt-6", variant: popular ? "default" : "outline" })}>
                    {p.price_kobo ? `Choose ${p.name}` : "Start free"}
                  </Link>
                </div>
              );
            })}
          </div>
          <p className="mt-6 text-center text-sm text-muted-foreground">Pay monthly, or pay yearly and get 2 months free. Cancel or change plan any time.</p>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-16 border-t bg-muted/30">
          <div className="mx-auto max-w-3xl px-4 py-16 sm:py-20">
            <h2 className="text-center text-3xl font-semibold tracking-tight">Questions you might have</h2>
            <div className="mt-8 divide-y rounded-2xl border bg-card">
              {FAQ.map((f) => (
                <details key={f.q} className="group px-5 py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="mt-2 text-sm text-muted-foreground">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final call to action */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
          <div className="rounded-3xl bg-primary px-6 py-12 text-center text-primary-foreground sm:px-12">
            <h2 className="text-balance text-3xl font-semibold tracking-tight">Start hearing from your customers today</h2>
            <p className="mx-auto mt-3 max-w-xl text-primary-foreground/85">Create your free feedback page in a few minutes. No card needed.</p>
            <Link href={startHref} className={buttonVariants({ size: "lg", variant: "secondary", className: "mt-8" })}>{user ? "Go to dashboard" : "Create my free account"}</Link>
          </div>
        </section>
      </main>

      <footer className="border-t bg-muted/30">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <Logo />
            <p className="mt-3 max-w-xs text-sm text-muted-foreground">Honest customer feedback and simple steps to improve.</p>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Product</h3>
            <ul className="mt-3 grid gap-2 text-sm text-muted-foreground">
              <li><a href="#how" className="hover:text-foreground">How it works</a></li>
              <li><a href="#features" className="hover:text-foreground">Features</a></li>
              <li><a href="#pricing" className="hover:text-foreground">Pricing</a></li>
              <li><a href="#faq" className="hover:text-foreground">FAQ</a></li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Account</h3>
            <ul className="mt-3 grid gap-2 text-sm text-muted-foreground">
              {user ? (
                <li><Link href="/dashboard" className="hover:text-foreground">Dashboard</Link></li>
              ) : (
                <>
                  <li><Link href="/register" className="hover:text-foreground">Create free account</Link></li>
                  <li><Link href="/login" className="hover:text-foreground">Log in</Link></li>
                  <li><Link href="/forgot-password" className="hover:text-foreground">Forgot password</Link></li>
                </>
              )}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Help</h3>
            <ul className="mt-3 grid gap-2 text-sm text-muted-foreground">
              <li><a href="#faq" className="hover:text-foreground">Common questions</a></li>
              {siteConfig.supportEmail && <li><a href={`mailto:${siteConfig.supportEmail}`} className="hover:text-foreground">{siteConfig.supportEmail}</a></li>}
            </ul>
          </div>
        </div>
        <div className="border-t">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-muted-foreground">
            <span>© {new Date().getFullYear()} {siteConfig.name}. All rights reserved.</span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <Link href="/privacy" className="hover:text-foreground">Privacy Policy</Link>
              <Link href="/terms" className="hover:text-foreground">Terms of Service</Link>
              <span>Prices in Nigerian Naira (₦).</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
