import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageSquareText, Pause, Pencil, Play, Trash2 } from "lucide-react";
import { growthReady, requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/request";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader, Section, Stat } from "@/components/app/bits";
import { SharePanel } from "@/components/app/share-panel";
import { ActionButton } from "@/components/app/action-button";
import { ReviewList, reviewListSelect, type ReviewListItem } from "@/components/app/review-list";
import { deleteCampaign, setCampaignStatus } from "@/app/actions/campaigns";
import { formatDate, pct } from "@/lib/format";
import { CAMPAIGN_PURPOSES } from "@/lib/constants";
import type { Campaign } from "@/types/db";

export const metadata: Metadata = { title: "Campaign" };

export default async function CampaignPage({ params, searchParams }: PageProps<"/campaigns/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const ws = await requireWorkspace();
  const supabase = await createClient();
  const { data: c } = await supabase.from("campaigns").select("*").eq("id", id).eq("business_id", ws.business.id).maybeSingle();
  if (!c) notFound();
  const campaign = c as Campaign;

  const [{ count: submissions }, { count: visits }, { data: reviews }, { count: questionCount }] = await Promise.all([
    supabase.from("reviews").select("id", { count: "exact", head: true }).eq("campaign_id", id),
    supabase.from("campaign_visits").select("id", { count: "exact", head: true }).eq("campaign_id", id),
    supabase.from("reviews").select(reviewListSelect(growthReady(ws))).eq("campaign_id", id).order("created_at", { ascending: false }).limit(10),
    supabase.from("campaign_questions").select("id", { count: "exact", head: true }).eq("campaign_id", id),
  ]);
  const url = `${await siteOrigin()}/r/${campaign.slug}`;
  const s = submissions ?? 0;
  const v = visits ?? 0;

  return (
    <>
      {(sp.welcome || sp.created) && (
        <div className="mb-4 rounded-lg border border-primary/20 bg-accent/50 px-4 py-3 text-sm">
          <p className="font-medium">{sp.welcome ? "Your workspace is ready. Step 2 of 2: share your first feedback link." : "Campaign created."}</p>
          <p className="text-muted-foreground">Copy the link, send it on WhatsApp, or print the QR code. Reviews will appear here as customers respond.</p>
        </div>
      )}
      <PageHeader
        title={campaign.name}
        description={`${CAMPAIGN_PURPOSES.find((p) => p.value === campaign.purpose)?.label ?? "Feedback"} · ${questionCount ?? 0} question${questionCount === 1 ? "" : "s"}${campaign.ask_rating ? " + rating" : ""}`}
        actions={
          <>
            <Badge variant={campaign.status === "active" ? "default" : "outline"}>{campaign.status === "active" ? "Active" : "Paused"}</Badge>
            <Link href={`/campaigns/${id}/edit`} className={buttonVariants({ variant: "outline", size: "sm" })}><Pencil /> Edit</Link>
            {campaign.status === "active" ? (
              <ActionButton size="sm" variant="outline" action={setCampaignStatus.bind(null, id, "paused")}><Pause /> Pause</ActionButton>
            ) : (
              <ActionButton size="sm" variant="outline" action={setCampaignStatus.bind(null, id, "active")}><Play /> Activate</ActionButton>
            )}
            {ws.isManager && (
              <ActionButton
                size="sm"
                variant="ghost"
                action={deleteCampaign.bind(null, id)}
                confirm={{ title: "Delete this campaign?", description: "Its link and QR code will stop working. Reviews already collected are kept and still count toward this month's usage.", confirmLabel: "Delete campaign", destructive: true }}
              >
                <Trash2 /> Delete
              </ActionButton>
            )}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Submissions" value={s} />
        <Stat label="Unique visits" value={v} hint="Link, QR & WhatsApp opens" />
        <Stat label="Conversion" value={v >= 10 ? `${pct(s, v)}%` : "—"} hint={v >= 10 ? "Submissions ÷ unique visits" : "Shown after 10 visits"} />
        <Stat label="Created" value={<span className="text-lg">{formatDate(campaign.created_at)}</span>} />
      </div>

      <Section title="Share this campaign" description="Send it through your own channels. The platform never messages customers for you." className="mb-6">
        <SharePanel url={url} businessName={ws.business.name} campaignName={campaign.name} paused={campaign.status !== "active"} />
      </Section>

      <Section
        title="Latest reviews from this campaign"
        actions={s > 0 ? <Link href={`/reviews?campaign=${id}`} className="text-sm text-primary">View all</Link> : undefined}
      >
        {(reviews ?? []).length === 0 ? (
          <EmptyState icon={MessageSquareText} title="No reviews yet" description="Share the link above. Submissions show up here instantly." />
        ) : (
          <div className="-m-4">
            <ReviewList reviews={(reviews ?? []) as unknown as ReviewListItem[]} showCampaign={false} />
          </div>
        )}
      </Section>
    </>
  );
}
