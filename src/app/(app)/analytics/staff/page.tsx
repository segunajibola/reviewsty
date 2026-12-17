import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Users } from "lucide-react";
import { growthReady, requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, MigrationNotice, PageHeader, Section, SentimentBadge, UpgradeCard } from "@/components/app/bits";
import { STAFF_MIN_SAMPLE } from "@/lib/staff";
import { formatDate } from "@/lib/format";
import type { Sentiment } from "@/types/db";

export const metadata: Metadata = { title: "Staff mentions" };

type MentionRow = { id: string; review_id: string; staff_member_id: string | null; name_mentioned: string; sentiment: Sentiment; quote: string | null; created_at: string };

export default async function StaffAnalyticsPage() {
  const ws = await requireWorkspace();
  const back = <Link href="/analytics" className={buttonVariants({ variant: "ghost", size: "sm" })}><ArrowLeft /> Analytics</Link>;
  if (!growthReady(ws)) return <><PageHeader title="Staff mentions" actions={back} /><MigrationNotice /></>;
  if (!ws.can("staff_mentions")) return <><PageHeader title="Staff mentions" actions={back} /><UpgradeCard feature="staff_mentions" /></>;

  const supabase = await createClient();
  const [{ data: staffData }, { data: mentionData }] = await Promise.all([
    supabase.from("staff_members").select("id, name").eq("business_id", ws.business.id).order("name"),
    supabase
      .from("review_staff_mentions")
      .select("id, review_id, staff_member_id, name_mentioned, sentiment, quote, created_at")
      .eq("business_id", ws.business.id)
      .order("created_at", { ascending: false })
      .limit(2000),
  ]);
  const staff = (staffData ?? []) as { id: string; name: string }[];
  const mentions = (mentionData ?? []) as MentionRow[];

  return (
    <>
      <PageHeader
        title="Staff mentions"
        description="Only counts names customers actually wrote. Tone is an automatic estimate from the sentence the name is in: read the evidence."
        actions={back}
      />
      {staff.length === 0 ? (
        <EmptyState icon={Users} title="Add your team's names first" description="Go to Settings → Staff and add the names customers use." action={<Link href="/settings/staff" className={buttonVariants({ size: "sm" })}>Add names</Link>} />
      ) : (
        <div className="grid gap-4">
          {staff.map((s) => {
            const rows = mentions.filter((m) => m.staff_member_id === s.id);
            const n = rows.length;
            const count = (k: Sentiment) => rows.filter((r) => r.sentiment === k).length;
            const enough = n >= STAFF_MIN_SAMPLE;
            return (
              <Section
                key={s.id}
                title={s.name}
                description={
                  n === 0
                    ? "Not mentioned by name yet."
                    : `${n} review${n === 1 ? "" : "s"} mention ${s.name}: ${count("positive")} positive, ${count("negative")} negative, ${count("mixed")} mixed, ${count("neutral")} neutral.`
                }
              >
                {n === 0 ? (
                  <p className="text-sm text-muted-foreground">Nothing to show.</p>
                ) : (
                  <div className="grid gap-3">
                    <p className="text-sm">
                      {enough ? (
                        <>
                          {Math.round((count("positive") / n) * 100)}% of mentions read as positive, from {n} reviews.
                        </>
                      ) : (
                        <span className="text-muted-foreground">
                          Not enough mentions to see a pattern yet ({n} of {STAFF_MIN_SAMPLE} needed). Don&apos;t judge anyone on a few reviews. Read them below.
                        </span>
                      )}
                    </p>
                    <ul className="grid gap-2">
                      {rows.slice(0, 5).map((m) => (
                        <li key={m.id} className="rounded-lg border p-3 text-sm">
                          <div className="flex items-center justify-between gap-2">
                            <SentimentBadge sentiment={m.sentiment} />
                            <span className="text-xs text-muted-foreground">{formatDate(m.created_at)}</span>
                          </div>
                          {m.quote && <blockquote className="mt-2 text-pretty">&ldquo;{m.quote}&rdquo;</blockquote>}
                          <Link href={`/reviews/${m.review_id}`} className="mt-1 inline-block text-xs underline underline-offset-2">Open review</Link>
                        </li>
                      ))}
                    </ul>
                    {n > 5 && <p className="text-xs text-muted-foreground">Showing the 5 most recent of {n}.</p>}
                  </div>
                )}
              </Section>
            );
          })}
        </div>
      )}
    </>
  );
}
