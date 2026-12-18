import Image from "next/image";
import Link from "next/link";
import {
  BarChart3, BedDouble, BellRing, Check, ChevronDown, ClipboardList, Coffee, Languages, Lightbulb, MessageCircle, MessageSquareReply,
  Mic, PartyPopper, Phone, QrCode, Scissors, Share2, ShieldCheck, Star, UserRoundCheck, UtensilsCrossed, Wine,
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
  { icon: UtensilsCrossed, label: "Restaurants" },
  { icon: Wine, label: "Lounges & bars" },
  { icon: Coffee, label: "Cafés & bakeries" },
  { icon: BedDouble, label: "Hotels & short-lets" },
  { icon: Scissors, label: "Salons, barbers & spas" },
  { icon: PartyPopper, label: "Event centres" },
];

const STEPS = [
  { icon: QrCode, title: "Share your feedback link", body: "Sign up and you get your own feedback page. Share the link on WhatsApp, or print the QR code and place it on your counter, receipts or delivery bags." },
  { icon: MessageCircle, title: "Customers tell you how it went", body: "They open it on their phone, tap a star rating and write a few words. No app to download and no account to create. It takes about a minute." },
  { icon: Lightbulb, title: "See what matters most", body: "Reviewsty reads every response and groups them: what customers love, and what keeps coming up as a problem, with the real comments behind it." },
  { icon: ClipboardList, title: "Fix it and watch things improve", body: "Get simple, practical steps for each problem, turn them into a to-do list, and see your ratings change as new feedback comes in." },
];

/** The three things owners pay for, shown large. */
const MAIN_FEATURES = [
  {
    icon: BellRing,
    title: "Catch unhappy customers early",
    body: "Low ratings and complaints are flagged the moment they arrive. If the customer left their number, call or WhatsApp them in one tap and put it right.",
  },
  {
    icon: Star,
    title: "Get more Google reviews",
    body: "After sending their feedback, every customer is invited to review you on Google in one tap, so reviews stop depending on luck.",
  },
  {
    icon: MessageSquareReply,
    title: "Reply fast, without the stress",
    body: "Get a polite, specific reply drafted for any review. Edit it and send it yourself. Nothing is ever sent automatically.",
  },
];

/** Everything else, shown compactly. */
const MORE_FEATURES = [
  { icon: Lightbulb, title: "Top problems, ranked", body: "Repeated complaints grouped, with the real comments behind each one." },
  { icon: UserRoundCheck, title: "Staff recognition", body: "See which team members customers praise by name. Business plan." },
  { icon: Mic, title: "Voice notes", body: "Customers can speak instead of typing. Business plan." },
  { icon: Share2, title: "Share good reviews", body: "Turn kind words into images for WhatsApp Status and Instagram." },
  { icon: BarChart3, title: "Simple reports", body: "Ratings and feedback month by month, plus a monthly PDF." },
  { icon: ClipboardList, title: "Fix-it plans", body: "Turn each problem into tasks with deadlines and owners." },
];

const FAQ = [
  { q: "Will my customers actually bother?", a: "It takes about a minute: scan, tap a star, write a line or two. No app and no account, and they can answer in English, Pidgin, Yorùbá, Igbo or Hausa." },
  { q: "What if I get lots of bad feedback?", a: "That's the point. Feedback comes to you privately, not to Google. Hearing about a cold meal tonight is far better than reading about it in a 1-star review next week." },
  { q: "Do I need to be good with technology?", a: "No. Sign up, print your QR code and put it on your tables, counter or receipts. If you can use WhatsApp, you can use Reviewsty." },
  { q: "Does a QR scan or link click count as a review?", a: "No. Only feedback a customer actually sends counts towards your monthly allowance. Scans and visits are shown separately so you can see how many people opened your page." },
  { q: "What happens when I reach my monthly limit?", a: "Your page stops accepting new feedback until the next month starts, and you can upgrade at any time to continue straight away. You never lose the reviews you already have." },
  { q: "Will you post my customers' reviews online?", a: "Never on your behalf. You decide what to share, and only reviews where the customer ticked “you may share my feedback” can be shared. We only show their first name, or no name at all." },
  { q: "How do I pay, and can I cancel?", a: "Pay monthly, or yearly and get 2 months free, in Naira. You can cancel or switch plans whenever you like and keep your paid features until the end of the period you paid for." },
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

/** Illustration of what the owner sees (an example, not real data). */
function OwnerAlertExample() {
  return (
    <div className="relative mx-auto grid w-full max-w-sm gap-3" aria-hidden>
      <p className="text-center text-xs text-muted-foreground">Example of what you see</p>
      <div className="rounded-2xl border border-red-200 bg-card p-4 shadow-xl">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
            <BellRing className="size-3.5" /> Needs attention
          </span>
          <span className="text-xs text-muted-foreground">2 min ago</span>
        </div>
        <div className="mt-3 flex gap-0.5">
          {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={n <= 2 ? "size-4 fill-amber-400 text-amber-400" : "size-4 text-muted-foreground/30"} />)}
        </div>
        <p className="mt-2 text-sm">&ldquo;We waited 40 minutes for our mains and nobody checked on us.&rdquo;</p>
        <p className="mt-1 text-xs text-muted-foreground">Dine-in feedback · asked to be contacted</p>
        <div className="mt-4 flex gap-2">
          <span className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#25D366] text-sm font-medium text-white"><MessageCircle className="size-4" /> WhatsApp</span>
          <span className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border text-sm"><Phone className="size-4" /> Call</span>
        </div>
      </div>
      <div className="rounded-2xl border bg-card p-4 shadow-md">
        <div className="flex items-center justify-between">
          <div className="flex gap-0.5">
            {[1, 2, 3, 4, 5].map((n) => <Star key={n} className="size-4 fill-amber-400 text-amber-400" />)}
          </div>
          <span className="text-xs text-muted-foreground">8 min ago</span>
        </div>
        <p className="mt-2 text-sm">&ldquo;Tunde made our anniversary dinner special.&rdquo;</p>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-emerald-700"><Check className="size-3.5" /> Invited to review you on Google</p>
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
            <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">Unhappy customers don&apos;t complain. They stop coming back.</h1>
            <p className="mx-auto mt-5 max-w-xl text-pretty text-lg text-muted-foreground lg:mx-0">
              Customers scan a QR code and tell you privately what went wrong, so you can fix it while it still matters. Happy
              customers get one tap to your Google page.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
              <Link href={startHref} className={buttonVariants({ size: "lg" })}>{user ? "Go to dashboard" : "Start free today"}</Link>
              <a href="#how" className={buttonVariants({ size: "lg", variant: "outline" })}>See how it works</a>
            </div>
            <ul className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground lg:justify-start">
              <li className="flex items-center gap-1.5"><Check className="size-4 text-primary" /> Free plan, no card needed</li>
              <li className="flex items-center gap-1.5"><Check className="size-4 text-primary" /> Set up in minutes</li>
              <li className="flex items-center gap-1.5"><Check className="size-4 text-primary" /> English, Pidgin, Yorùbá, Igbo, Hausa</li>
            </ul>
          </div>
          <OwnerAlertExample />
        </section>

        {/* Who it's for */}
        <section className="border-y bg-muted/30">
          <div className="mx-auto max-w-6xl px-4 py-12">
            <h2 className="text-center text-sm font-medium text-muted-foreground">Built for restaurants, lounges and every place where guests come back, or don&apos;t</h2>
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
        <section className="mx-auto max-w-5xl px-4 py-16 text-center sm:py-20">
          <h2 className="text-balance text-3xl font-semibold tracking-tight">Hear about bad experiences before Google does</h2>
          <p className="mx-auto mt-4 max-w-2xl text-pretty text-muted-foreground">
            Most people won&apos;t tell you to your face that the food was cold, the wait was long or the price felt too high.
            Reviewsty gives them an easy, private way to tell you, so you can fix small problems before they cost you customers,
            and know exactly what you&apos;re doing right.
          </p>
          <figure className="mt-10">
            <Image
              src="/images/restaurant-qr-table.webp"
              alt="Two diners at a restaurant table. A card on the table reads “How was your meal? Scan to tell us” with a QR code, and one diner is rating the meal on his phone."
              width={1600}
              height={1000}
              sizes="(min-width: 1024px) 992px, 100vw"
              className="h-auto w-full rounded-2xl border shadow-sm"
            />
            <figcaption className="mt-3 text-sm text-muted-foreground">A QR card on every table. Customers scan, rate and tell you in about a minute.</figcaption>
          </figure>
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
          <h2 className="text-center text-3xl font-semibold tracking-tight">Keep customers coming back</h2>
          <p className="mt-2 text-center text-muted-foreground">Three things that protect your reputation every single day.</p>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {MAIN_FEATURES.map((f) => (
              <div key={f.title} className="rounded-2xl border bg-card p-6">
                <div className="grid size-11 place-items-center rounded-xl bg-primary/10"><f.icon className="size-6 text-primary" /></div>
                <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-col gap-4 rounded-2xl bg-primary/5 p-6 sm:flex-row sm:items-center">
            <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><Languages className="size-6" /></div>
            <div>
              <h3 className="text-lg font-semibold">Customers answer in their own language</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Your feedback page works in English, Pidgin, Yorùbá, Igbo and Hausa. You read clear summaries in English, and their exact words are always kept.
              </p>
            </div>
          </div>

          <h3 className="mt-12 text-center text-sm font-medium text-muted-foreground">And more</h3>
          <div className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {MORE_FEATURES.map((f) => (
              <div key={f.title} className="flex gap-3">
                <f.icon className="mt-0.5 size-5 shrink-0 text-primary" />
                <div>
                  <p className="font-medium">{f.title}</p>
                  <p className="text-sm text-muted-foreground">{f.body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Founder and trust */}
        <section className="border-y bg-muted/30">
          <div className="mx-auto max-w-3xl px-4 py-16 text-center">
            <figure>
              <blockquote className="text-pretty text-xl leading-relaxed sm:text-2xl">
                &ldquo;I built Reviewsty because I kept seeing great Nigerian businesses lose customers over small problems nobody told them about.
                Message me directly. I&apos;ll help you set up your page and print your first QR cards.&rdquo;
              </blockquote>
              <figcaption className="mt-4 font-medium text-muted-foreground">Founder</figcaption>
            </figure>
            <div>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                {siteConfig.supportWhatsapp && (
                  <a
                    href={`https://wa.me/${siteConfig.supportWhatsapp}?text=${encodeURIComponent("Hi, I'd like to know more about Reviewsty.")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#25D366] px-4 text-sm font-medium text-white hover:opacity-90"
                  >
                    <MessageCircle className="size-4" /> Chat with me on WhatsApp
                  </a>
                )}
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <ShieldCheck className="size-4 text-primary" /> Every review is from a real customer, with the proof.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-16 sm:py-20">
          <h2 className="text-center text-3xl font-semibold tracking-tight">Simple prices in Naira</h2>
          <p className="mt-2 text-center text-muted-foreground">Start free with {freeLimit} reviews a month. Upgrade only when you need more.</p>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {plans.map((p, idx) => {
              const recommended = p.code === "pro";
              const prev = idx > 0 ? plans[idx - 1] : null;
              const extras = p.features.filter((f) => f in FEATURES && !(prev && prev.features.includes(f)));
              return (
                <div key={p.code} className={`relative flex flex-col rounded-2xl border bg-card p-6 ${recommended ? "border-primary shadow-md ring-1 ring-primary" : ""}`}>
                  {recommended && <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-0.5 text-xs font-medium text-primary-foreground">Recommended</span>}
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
                  <Link href={user ? "/billing" : "/register"} className={buttonVariants({ className: "mt-6", variant: recommended ? "default" : "outline" })}>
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
