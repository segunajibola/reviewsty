import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ExternalLink, Search, Sparkles } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { EmptyState, PageHeader, UpgradeCard } from "@/components/app/bits";
import { LEARNING_TOPICS } from "@/lib/constants";
import { bookSearchUrl, searchUrl } from "@/lib/ai/postprocess";
import { cn } from "@/lib/utils";
import type { LearningResource, ResourceSuggestion, SavedResource } from "@/types/db";
import { ResourceActions } from "./resource-actions";

export const metadata: Metadata = { title: "Learn & Improve" };

const TABS = [
  { key: "for-you", label: "Recommended for you" },
  { key: "do", label: "What to Do" },
  { key: "read", label: "What to Read" },
  { key: "watch", label: "What to Watch" },
  { key: "learn", label: "What to Learn" },
  { key: "saved", label: "My list" },
] as const;

const VERIFICATION_LABEL = {
  platform_guide: "Platform guide",
  curated: "Curated title",
  search_suggestion: "Search link",
} as const;

export default async function LearnPage({ searchParams }: PageProps<"/learn">) {
  const ws = await requireWorkspace();
  const sp = await searchParams;
  const header = <PageHeader title="Learn & Improve" description="Practical guides, books, videos and courses for the problems your customers mention." />;
  if (!ws.can("learning")) return <>{header}<UpgradeCard feature="learning" /></>;

  const tab = (TABS.find((t) => t.key === sp.tab)?.key ?? "for-you") as (typeof TABS)[number]["key"];
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const topic = typeof sp.topic === "string" && sp.topic in LEARNING_TOPICS ? sp.topic : "";
  const planParam = typeof sp.plan === "string" && /^[0-9a-f-]{36}$/i.test(sp.plan) ? sp.plan : null;

  const supabase = await createClient();
  const [{ data: resData }, { data: savedData }, { data: plansData }, { data: insightData }, { data: recData }] = await Promise.all([
    supabase.from("learning_resources").select("*").order("section").order("title"),
    supabase.from("saved_resources").select("*").eq("business_id", ws.business.id),
    supabase.from("improvement_plans").select("id, title").eq("business_id", ws.business.id).in("status", ["not_started", "in_progress"]).order("created_at", { ascending: false }),
    supabase.from("business_insights").select("category").eq("business_id", ws.business.id).in("status", ["open", "acknowledged"]).eq("kind", "problem"),
    supabase.from("improvement_recommendations").select("resource_suggestions, insight:business_insights(id, title)").eq("business_id", ws.business.id).neq("status", "dismissed").limit(10),
  ]);
  const resources = (resData ?? []) as LearningResource[];
  const saved = new Map(((savedData ?? []) as SavedResource[]).map((s) => [s.resource_id, s]));
  const plans = (plansData ?? []) as { id: string; title: string }[];
  const problemTopics = new Set(((insightData ?? []) as { category: string | null }[]).map((i) => i.category).filter(Boolean) as string[]);
  const aiSuggestions = ((recData ?? []) as unknown as { resource_suggestions: ResourceSuggestion[]; insight: { id: string; title: string } | null }[]).flatMap((r) =>
    r.resource_suggestions.map((s) => ({ ...s, insight: r.insight })),
  );

  let list = resources;
  if (tab === "for-you") list = resources.filter((r) => r.topics.some((t) => problemTopics.has(t)));
  else if (tab === "saved") list = resources.filter((r) => saved.has(r.id));
  else list = resources.filter((r) => r.section === tab);
  if (topic) list = list.filter((r) => r.topics.includes(topic));
  if (q) {
    const needle = q.toLowerCase();
    list = list.filter((r) => [r.title, r.author ?? "", r.description, r.topics.join(" ")].join(" ").toLowerCase().includes(needle));
  }
  const href = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const merged = { tab, q, topic, plan: planParam ?? "", ...patch };
    for (const [k, v] of Object.entries(merged)) if (v && !(k === "tab" && v === "for-you")) p.set(k, v);
    return `/learn${p.size ? `?${p}` : ""}`;
  };

  return (
    <>
      {header}
      {planParam && <p className="mb-4 rounded-lg border bg-accent/40 px-3 py-2 text-sm">Saving a resource now links it to your plan. <Link href={`/plans/${planParam}`} className="text-primary">Back to plan</Link></p>}
      <div className="mb-4 flex gap-1 overflow-x-auto border-b">
        {TABS.map((t) => (
          <Link key={t.key} href={href({ tab: t.key })} className={cn("-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap", tab === t.key ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {t.label}{t.key === "saved" && saved.size ? ` (${saved.size})` : ""}
          </Link>
        ))}
      </div>
      <form className="mb-4 flex flex-wrap gap-2" action="/learn">
        <input type="hidden" name="tab" value={tab} />
        {planParam && <input type="hidden" name="plan" value={planParam} />}
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
          <Input name="q" defaultValue={q} placeholder="Search resources…" className="h-8 pl-8" aria-label="Search resources" />
        </div>
        <div className="flex flex-wrap gap-1">
          {Object.entries(LEARNING_TOPICS).map(([k, label]) => (
            <Link key={k} href={href({ topic: topic === k ? null : k })} className={cn("rounded-full border px-2.5 py-1 text-xs", topic === k ? "border-primary bg-accent" : "text-muted-foreground hover:bg-muted")}>{label}</Link>
          ))}
        </div>
      </form>

      {tab === "for-you" && aiSuggestions.length > 0 && (
        <section className="mb-6 rounded-xl border bg-card">
          <div className="border-b px-4 py-3">
            <p className="flex items-center gap-1.5 text-sm font-medium"><Sparkles className="size-4" /> Topics suggested by your AI recommendations</p>
            <p className="text-xs text-muted-foreground">These are search suggestions generated by AI — not verified resources. Always judge the quality of what you find.</p>
          </div>
          <ul className="grid gap-x-6 gap-y-2 p-4 sm:grid-cols-2">
            {aiSuggestions.slice(0, 12).map((s, i) => (
              <li key={i} className="text-sm">
                <a href={searchUrl(s.type, s.search_query)} target="_blank" rel="noreferrer" className="font-medium hover:underline">{s.topic} <ExternalLink className="inline size-3" /></a>
                <span className="block text-xs text-muted-foreground">{s.type} search{s.insight ? <> · for <Link href={`/insights/${s.insight.id}`} className="hover:underline">{s.insight.title}</Link></> : null}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {list.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={tab === "for-you" ? "No personalised picks yet" : tab === "saved" ? "Your list is empty" : "No resources match"}
          description={tab === "for-you" ? "Once AI Insights finds problems in your feedback, matching resources appear here. Browse the other tabs meanwhile." : "Try another search or topic."}
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.map((r) => {
            const s = saved.get(r.id);
            const external = r.verification === "curated" ? bookSearchUrl(r.title, r.author) : r.url;
            return (
              <li key={r.id} className="flex flex-col gap-2 rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    {r.body ? (
                      <Link href={`/learn/${r.id}`} className="font-medium hover:underline">{r.title}</Link>
                    ) : (
                      <a href={external ?? "#"} target="_blank" rel="noreferrer" className="font-medium hover:underline">{r.title} <ExternalLink className="inline size-3" /></a>
                    )}
                    {r.author && <p className="text-xs text-muted-foreground">by {r.author}</p>}
                  </div>
                  <Badge variant="outline" className="shrink-0 capitalize">{r.resource_type}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">{r.description}</p>
                <div className="flex flex-wrap gap-1 text-[11px] text-muted-foreground">
                  <span className="rounded bg-muted px-1.5 py-0.5">{VERIFICATION_LABEL[r.verification]}</span>
                  {r.topics.map((t) => <span key={t} className="rounded border px-1.5 py-0.5">{LEARNING_TOPICS[t] ?? t}</span>)}
                </div>
                <div className="mt-auto pt-1">
                  <ResourceActions resourceId={r.id} saved={!!s} status={s?.status ?? null} planId={s?.plan_id ?? null} plans={plans} defaultPlanId={planParam} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-6 text-xs text-muted-foreground">
        Platform guides are written by our team. Curated titles are well-known books listed by title and author — links open a search, not a shop. Video and course entries are search links, not endorsements of specific content.
      </p>
    </>
  );
}
