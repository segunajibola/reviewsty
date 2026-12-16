import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Quote } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isOpenAIConfigured } from "@/lib/server-env";
import { EmptyState, PageHeader, Stars, UpgradeCard } from "@/components/app/bits";
import { ActionButton } from "@/components/app/action-button";
import { createTestimonial } from "@/app/actions/improve";
import { formatDate, truncate } from "@/lib/format";
import type { Testimonial } from "@/types/db";
import { TestimonialCard } from "./testimonial-card";

export const metadata: Metadata = { title: "Testimonials" };

export default async function TestimonialsPage() {
  const ws = await requireWorkspace();
  const header = (
    <>
      <Link href="/reviews" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Reviews</Link>
      <PageHeader title="Testimonials" description="Turn genuine positive feedback into testimonials — with the customer's approval. Nothing is ever published automatically." />
    </>
  );
  if (!ws.can("testimonials")) return <>{header}<UpgradeCard feature="testimonials" /></>;

  const supabase = await createClient();
  const [{ data: items }, { data: positives }] = await Promise.all([
    supabase.from("testimonials").select("*").eq("business_id", ws.business.id).order("created_at", { ascending: false }),
    supabase
      .from("reviews")
      .select("id, customer_name, rating, content, created_at, testimonial:testimonials(id)")
      .eq("business_id", ws.business.id)
      .eq("is_archived", false)
      .or("sentiment.eq.positive,rating.gte.4")
      .neq("content", "")
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  const candidates = ((positives ?? []) as unknown as { id: string; customer_name: string | null; rating: number | null; content: string; created_at: string; testimonial: { id: string } | null }[]).filter((r) => !r.testimonial);
  const list = (items ?? []) as Testimonial[];
  const aiAllowed = ws.can("ai_responses") && isOpenAIConfigured;

  return (
    <>
      {header}
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="grid content-start gap-4">
          {list.length === 0 ? (
            <EmptyState icon={Quote} title="No testimonial candidates yet" description="Pick positive feedback from the list to start." />
          ) : (
            list.map((t) => <TestimonialCard key={t.id} t={t} aiAllowed={aiAllowed} />)
          )}
        </div>
        <div className="rounded-xl border bg-card">
          <p className="border-b px-4 py-3 text-sm font-medium">Positive feedback</p>
          {candidates.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No new positive feedback with written comments.</p>
          ) : (
            <ul className="divide-y">
              {candidates.map((r) => (
                <li key={r.id} className="grid gap-1.5 px-4 py-3">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{r.customer_name || "Anonymous"}</span>
                    <Stars rating={r.rating} />
                    <span className="ml-auto">{formatDate(r.created_at)}</span>
                  </div>
                  <p className="text-sm whitespace-pre-line text-muted-foreground">{truncate(r.content, 200)}</p>
                  <div><ActionButton size="xs" variant="outline" action={createTestimonial.bind(null, r.id, undefined)}>Select</ActionButton></div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
