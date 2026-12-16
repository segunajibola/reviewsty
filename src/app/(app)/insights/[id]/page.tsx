import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, ExternalLink, ListChecks, Search, Sparkles, XCircle } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { CategoryBadge, PageHeader, PriorityBadge, ScopeBadge, Section, SentimentBadge, SourceNote, Stars, UpgradeCard } from "@/components/app/bits";
import { ActionButton } from "@/components/app/action-button";
import { generateRecommendationForInsight, setInsightStatus, setRecommendationStatus } from "@/app/actions/reviews";
import { createPlanFromRecommendation } from "@/app/actions/improve";
import { searchUrl } from "@/lib/ai/postprocess";
import { formatDate, truncate } from "@/lib/format";
import type { BusinessInsight, ImprovementRecommendation, Sentiment } from "@/types/db";

export const metadata: Metadata = { title: "Insight" };

const DIFFICULTY = { easy: "Easy", moderate: "Moderate", difficult: "Difficult" };
const TYPE_LABEL: Record<string, string> = { article: "Article", book: "Book", video: "Video", course: "Course", guide: "Guide", tutorial: "Tutorial" };

export default async function InsightPage({ params }: PageProps<"/insights/[id]">) {
  const { id } = await params;
  const ws = await requireWorkspace();
  const supabase = await createClient();
  const { data } = await supabase.from("business_insights").select("*").eq("id", id).eq("business_id", ws.business.id).maybeSingle();
  if (!data) notFound();
  const insight = data as BusinessInsight;
  const [{ data: evidence }, { data: recData }, { data: plans }] = await Promise.all([
    supabase
      .from("insight_reviews")
      .select("quote, review:reviews(id, customer_name, rating, sentiment, content, created_at)")
      .eq("insight_id", id)
      .limit(50),
    supabase.from("improvement_recommendations").select("*").eq("insight_id", id).maybeSingle(),
    supabase.from("improvement_plans").select("id, title, status").eq("insight_id", id),
  ]);
  const ev = ((evidence ?? []) as unknown as { quote: string | null; review: { id: string; customer_name: string | null; rating: number | null; sentiment: Sentiment | null; content: string; created_at: string } | null }[]).filter((e) => e.review);
  const rec = recData as ImprovementRecommendation | null;

  return (
    <>
      <Link href="/insights" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Insights</Link>
      <PageHeader
        title={insight.title}
        actions={
          <>
            {insight.status !== "resolved" && <ActionButton size="sm" variant="outline" action={setInsightStatus.bind(null, id, "resolved")}><CheckCircle2 /> Mark resolved</ActionButton>}
            {insight.status === "open" && <ActionButton size="sm" variant="outline" action={setInsightStatus.bind(null, id, "acknowledged")}>Acknowledge</ActionButton>}
            {insight.status !== "dismissed" ? (
              <ActionButton size="sm" variant="ghost" action={setInsightStatus.bind(null, id, "dismissed")}><XCircle /> Dismiss</ActionButton>
            ) : (
              <ActionButton size="sm" variant="ghost" action={setInsightStatus.bind(null, id, "open")}>Reopen</ActionButton>
            )}
          </>
        }
      >
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {insight.kind !== "strength" && <PriorityBadge priority={insight.priority} />}
          <ScopeBadge insight={insight} />
          <CategoryBadge category={insight.category} />
          <Badge variant="outline" className="capitalize">{insight.kind}</Badge>
          {insight.status !== "open" && <Badge variant="outline" className="capitalize">{insight.status}</Badge>}
          <SourceNote provider={insight.provider} />
        </div>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="grid content-start gap-6">
          <Section title="What the feedback shows">
            <p className="text-sm">{insight.explanation}</p>
            {insight.scope === "observation" && (
              <p className="mt-3 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                Based on {insight.evidence_count === 1 ? "a single review" : `only ${insight.evidence_count} reviews`}. Treat it as a signal to watch, not a confirmed trend.
              </p>
            )}
            {insight.assumptions && (
              <div className="mt-4 border-t pt-3">
                <p className="text-xs font-medium text-muted-foreground">Interpretation & assumptions (not stated by customers)</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{insight.assumptions}</p>
              </div>
            )}
            {insight.suggested_next_step && (
              <div className="mt-4 border-t pt-3">
                <p className="text-xs font-medium text-muted-foreground">Suggested next step</p>
                <p className="mt-0.5 text-sm">{insight.suggested_next_step}</p>
              </div>
            )}
          </Section>

          <Section title="Improvement recommendation" description={rec ? <SourceNote provider={rec.provider} /> : "Practical actions based on this insight."}
            actions={rec && ws.can("recommendations") ? <ActionButton size="sm" variant="ghost" action={generateRecommendationForInsight.bind(null, id)}><Sparkles /> Regenerate</ActionButton> : undefined}>
            {!ws.can("recommendations") ? (
              <UpgradeCard feature="recommendations" compact />
            ) : !rec ? (
              <div className="flex flex-col items-start gap-2">
                <p className="text-sm text-muted-foreground">Get a step-by-step recommendation for this {insight.kind === "strength" ? "strength" : "issue"}, with learning topics and ways to measure progress.</p>
                <ActionButton action={generateRecommendationForInsight.bind(null, id)}><Sparkles /> Generate recommendation</ActionButton>
              </div>
            ) : (
              <div className="grid gap-5">
                <div className="flex flex-wrap gap-1.5">
                  <PriorityBadge priority={rec.priority} />
                  <Badge variant="outline">Difficulty: {DIFFICULTY[rec.difficulty]}</Badge>
                  {rec.status !== "new" && <Badge variant="secondary" className="capitalize">{rec.status}</Badge>}
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">1 · The problem</p>
                  <p className="mt-0.5 text-sm">{rec.problem}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">2 · Supporting evidence</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{insight.evidence_count} review{insight.evidence_count === 1 ? "" : "s"} — see the customer feedback on the right.</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">3 · Why it matters</p>
                  <p className="mt-0.5 text-sm">{rec.why_it_matters}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">4 · Recommended actions</p>
                  <ol className="mt-1 grid list-decimal gap-2 pl-5 text-sm">
                    {rec.actions.map((a, i) => (
                      <li key={i}><span className="font-medium">{a.title}.</span> <span className="text-muted-foreground">{a.detail}</span></li>
                    ))}
                  </ol>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">5 · Learning topics</p>
                  <p className="text-xs text-muted-foreground">Suggested searches — these are topics, not verified resources. Browse <Link href="/learn" className="text-primary">Learn &amp; Improve</Link> for curated material.</p>
                  <ul className="mt-2 grid gap-2">
                    {rec.resource_suggestions.map((s, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <Search className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                        <span className="min-w-0">
                          <a href={searchUrl(s.type, s.search_query)} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                            {s.topic} <ExternalLink className="inline size-3" />
                          </a>
                          <span className="ml-1 text-xs text-muted-foreground">({TYPE_LABEL[s.type] ?? s.type} search)</span>
                          {s.why && <span className="block text-xs text-muted-foreground">{s.why}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">6 · How to measure success</p>
                  <ul className="mt-1 list-disc pl-5 text-sm">{rec.success_metrics.map((m, i) => <li key={i}>{m}</li>)}</ul>
                </div>
                <div className="flex flex-wrap gap-2 border-t pt-4">
                  {(plans ?? []).length > 0 ? (
                    (plans ?? []).map((p) => (
                      <Link key={p.id} href={`/plans/${p.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}><ListChecks /> View plan: {truncate(String(p.title), 40)}</Link>
                    ))
                  ) : ws.can("improvement_plans") ? (
                    <ActionButton action={createPlanFromRecommendation.bind(null, rec.id)}><ListChecks /> Turn into improvement plan</ActionButton>
                  ) : (
                    <UpgradeCard feature="improvement_plans" compact />
                  )}
                  {rec.status !== "dismissed" ? (
                    <ActionButton variant="ghost" action={setRecommendationStatus.bind(null, rec.id, "dismissed", id)}>Not useful</ActionButton>
                  ) : (
                    <ActionButton variant="ghost" action={setRecommendationStatus.bind(null, rec.id, "new", id)}>Restore</ActionButton>
                  )}
                </div>
              </div>
            )}
          </Section>
        </div>

        <Section title={`Customer evidence (${ev.length})`} description="The reviews behind this insight. Quotes are exact customer words.">
          <ul className="-m-4 divide-y">
            {ev.map(({ quote, review }) => (
              <li key={review!.id}>
                <Link href={`/reviews/${review!.id}`} className="block px-4 py-3 hover:bg-muted/50">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{review!.customer_name || "Anonymous"}</span>
                    <Stars rating={review!.rating} />
                    <SentimentBadge sentiment={review!.sentiment} />
                    <span className="ml-auto">{formatDate(review!.created_at)}</span>
                  </div>
                  <p className="mt-1 text-sm">{quote ? <>“{quote}”</> : <span className="text-muted-foreground">{truncate(review!.content.replace(/\n+/g, " · "), 180)}</span>}</p>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </>
  );
}
