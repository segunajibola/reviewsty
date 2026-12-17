import Link from "next/link";
import { Lock, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CATEGORY_LABEL, PLAN_STATUS_LABEL, PRIORITY_LABEL, SENTIMENT_LABEL } from "@/lib/constants";
import { FEATURES, FEATURE_MIN_PLAN, type FeatureKey } from "@/lib/plans";
import type { BusinessInsight, PlanStatus, Priority, ScorecardCategory, Sentiment } from "@/types/db";

export function PageHeader({ title, description, actions, children }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Section({ title, description, actions, children, className }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border bg-card", className)}>
      <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
        <div>
          <h2 className="text-sm font-medium">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

export function EmptyState({ icon: Icon, title, description, action }: { icon?: React.ElementType; title: string; description?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center">
      {Icon && (
        <div className="mb-3 rounded-full bg-muted p-2.5 text-muted-foreground">
          <Icon className="size-5" />
        </div>
      )}
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, href }: { label: string; value: React.ReactNode; hint?: React.ReactNode; href?: string }) {
  const body = (
    <div className="h-full rounded-xl border bg-card px-4 py-3 transition-colors hover:border-foreground/20">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function UpgradeCard({ feature, compact }: { feature: FeatureKey; compact?: boolean }) {
  const plan = FEATURE_MIN_PLAN[feature] === "business" ? "Business" : "Pro";
  return (
    <div className={cn("flex flex-col items-start gap-3 rounded-xl border bg-accent/40 sm:flex-row sm:items-center sm:justify-between", compact ? "p-3" : "p-5")}>
      <div className="flex gap-3">
        <div className="mt-0.5 rounded-md bg-background p-1.5 text-accent-foreground ring-1 ring-border">
          <Lock className="size-4" />
        </div>
        <div>
          <p className="text-sm font-medium">{FEATURES[feature]} is on the {plan} plan</p>
          {!compact && <p className="mt-0.5 text-sm text-muted-foreground">Upgrade to unlock it. You keep all your existing reviews and campaigns.</p>}
        </div>
      </div>
      <Link href="/billing" className={buttonVariants({ size: "sm" })}>
        <Sparkles /> See plans
      </Link>
    </div>
  );
}

const SENTIMENT_STYLE: Record<Sentiment, string> = {
  positive: "bg-[#257de0]/10 text-[#1b64be] border-[#257de0]/20",
  neutral: "bg-muted text-muted-foreground border-border",
  mixed: "bg-[#f2a600]/12 text-[#8a5a00] border-[#f2a600]/30",
  negative: "bg-[#ec4647]/10 text-[#b42324] border-[#ec4647]/20",
};

export function SentimentBadge({ sentiment }: { sentiment: Sentiment | null }) {
  if (!sentiment) return <Badge variant="outline" className="text-muted-foreground">Not analysed</Badge>;
  return <Badge variant="outline" className={SENTIMENT_STYLE[sentiment]}>{SENTIMENT_LABEL[sentiment]}</Badge>;
}

const PRIORITY_STYLE: Record<Priority, string> = {
  high: "bg-[#ec4647]/10 text-[#b42324] border-[#ec4647]/20",
  medium: "bg-[#f2a600]/12 text-[#8a5a00] border-[#f2a600]/30",
  low: "bg-muted text-muted-foreground border-border",
};
export function PriorityBadge({ priority }: { priority: Priority }) {
  return <Badge variant="outline" className={PRIORITY_STYLE[priority]}>{PRIORITY_LABEL[priority]} priority</Badge>;
}

export function PlanStatusBadge({ status }: { status: PlanStatus }) {
  const cls =
    status === "completed" ? "bg-emerald-50 text-emerald-800 border-emerald-600/20" : status === "in_progress" ? "bg-[#257de0]/10 text-[#1b64be] border-[#257de0]/20" : status === "cancelled" ? "bg-muted text-muted-foreground line-through" : "";
  return <Badge variant="outline" className={cls}>{PLAN_STATUS_LABEL[status]}</Badge>;
}

export function CategoryBadge({ category }: { category: ScorecardCategory | null }) {
  if (!category) return null;
  return <Badge variant="secondary">{CATEGORY_LABEL[category]}</Badge>;
}

export function SourceNote({ provider }: { provider: "openai" | "fallback" }) {
  return provider === "openai" ? (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Sparkles className="size-3" /> AI-generated</span>
  ) : (
    <span className="text-xs text-muted-foreground">Basic rule-based analysis (AI not used)</span>
  );
}

export function Stars({ rating, className }: { rating: number | null; className?: string }) {
  if (!rating) return null;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-sm tabular-nums", className)} aria-label={`${rating} out of 5`}>
      <span className="text-amber-500">{"★".repeat(rating)}</span>
      <span className="text-muted-foreground/40">{"★".repeat(5 - rating)}</span>
    </span>
  );
}

export function ScopeBadge({ insight }: { insight: Pick<BusinessInsight, "scope" | "evidence_count"> }) {
  return insight.scope === "trend" ? (
    <Badge variant="secondary">Pattern · {insight.evidence_count} reviews</Badge>
  ) : (
    <Badge variant="outline">{insight.evidence_count === 1 ? "Single observation" : `Early signal · ${insight.evidence_count} reviews`}</Badge>
  );
}

export function MigrationNotice() {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
      <p className="font-medium">This feature needs a database update</p>
      <p className="mt-1">
        Apply the migration <code className="rounded bg-background/60 px-1">20261218000001_growth_features.sql</code> to your Supabase project, then reload this page.
      </p>
    </div>
  );
}
