import Link from "next/link";
import { MessageSquareText, Sparkles } from "lucide-react";
import { SentimentBadge, Stars } from "@/components/app/bits";
import { timeAgo, truncate } from "@/lib/format";
import type { Review } from "@/types/db";

export type ReviewListItem = Pick<Review, "id" | "customer_name" | "rating" | "content" | "sentiment" | "created_at" | "mode"> & {
  campaign?: { name: string } | null;
  analysis?: { summary: string; topics: { name: string; sentiment: string }[] } | null;
};

export function ReviewList({ reviews, showCampaign = true }: { reviews: ReviewListItem[]; showCampaign?: boolean }) {
  return (
    <ul className="divide-y">
      {reviews.map((r) => (
        <li key={r.id}>
          <Link href={`/reviews/${r.id}`} className="block px-4 py-3 transition-colors hover:bg-muted/50">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">{r.customer_name || "Anonymous customer"}</span>
              <Stars rating={r.rating} />
              <SentimentBadge sentiment={r.sentiment} />
              {r.mode === "conversation" && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><MessageSquareText className="size-3" /> Conversation</span>}
              <span className="ml-auto text-xs text-muted-foreground">{timeAgo(r.created_at)}</span>
            </div>
            {r.analysis?.summary ? (
              <p className="mt-1 text-sm text-muted-foreground">
                <Sparkles className="mr-1 inline size-3" />
                {truncate(r.analysis.summary, 220)}
              </p>
            ) : (
              <p className="mt-1 line-clamp-2 whitespace-pre-line text-sm text-muted-foreground">{truncate(r.content.replace(/\n+/g, " · "), 220) || "Rating only"}</p>
            )}
            <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs text-muted-foreground">
              {showCampaign && r.campaign?.name && <span className="rounded bg-muted px-1.5 py-0.5">{r.campaign.name}</span>}
              {(r.analysis?.topics ?? []).slice(0, 4).map((t) => (
                <span key={t.name} className="rounded border px-1.5 py-0.5">{t.name}</span>
              ))}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export const REVIEW_LIST_SELECT = "id, customer_name, rating, content, sentiment, created_at, mode, campaign:campaigns(name), analysis:review_ai_analyses(summary, topics)";
