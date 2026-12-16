import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, UpgradeCard } from "@/components/app/bits";
import { SimpleMarkdown } from "@/components/app/markdown";
import { bookSearchUrl } from "@/lib/ai/postprocess";
import { LEARNING_TOPICS } from "@/lib/constants";
import type { LearningResource, SavedResource } from "@/types/db";
import { ResourceActions } from "../resource-actions";

export const metadata: Metadata = { title: "Resource" };

export default async function ResourcePage({ params }: PageProps<"/learn/[id]">) {
  const { id } = await params;
  const ws = await requireWorkspace();
  if (!ws.can("learning")) return <UpgradeCard feature="learning" />;
  const supabase = await createClient();
  const [{ data }, { data: s }, { data: plans }] = await Promise.all([
    supabase.from("learning_resources").select("*").eq("id", id).maybeSingle(),
    supabase.from("saved_resources").select("*").eq("business_id", ws.business.id).eq("resource_id", id).maybeSingle(),
    supabase.from("improvement_plans").select("id, title").eq("business_id", ws.business.id).in("status", ["not_started", "in_progress"]),
  ]);
  if (!data) notFound();
  const r = data as LearningResource;
  const saved = s as SavedResource | null;
  return (
    <div className="max-w-2xl">
      <Link href="/learn" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Learn &amp; Improve</Link>
      <PageHeader title={r.title} description={r.author ? `by ${r.author}` : r.description} />
      <div className="mb-4 flex flex-wrap gap-1 text-xs text-muted-foreground">
        {r.topics.map((t) => <span key={t} className="rounded border px-1.5 py-0.5">{LEARNING_TOPICS[t] ?? t}</span>)}
      </div>
      <div className="mb-6"><ResourceActions resourceId={r.id} saved={!!saved} status={saved?.status ?? null} planId={saved?.plan_id ?? null} plans={(plans ?? []) as { id: string; title: string }[]} /></div>
      <article className="rounded-xl border bg-card p-5">
        {r.body ? <SimpleMarkdown source={r.body} /> : <p className="text-sm text-muted-foreground">{r.description}</p>}
        {!r.body && (
          <a href={(r.verification === "curated" ? bookSearchUrl(r.title, r.author) : r.url) ?? "#"} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm text-primary">
            Find it <ExternalLink className="size-3" />
          </a>
        )}
      </article>
    </div>
  );
}
