import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, ArchiveRestore, ArrowLeft, Lightbulb, Quote, Sparkles, Trash2 } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isOpenAIConfigured } from "@/lib/server-env";
import { Badge } from "@/components/ui/badge";
import { PageHeader, Section, SentimentBadge, SourceNote, Stars } from "@/components/app/bits";
import { ActionButton } from "@/components/app/action-button";
import { CopyButton } from "@/components/app/copy-button";
import { deleteReply, deleteReview, reanalyzeReview, setReviewArchived } from "@/app/actions/reviews";
import { createTestimonial } from "@/app/actions/improve";
import { formatDateTime } from "@/lib/format";
import { CATEGORY_LABEL, RATING_PROMPT } from "@/lib/constants";
import type { ConversationMessage, Review, ReviewAnalysis, ReviewAnswer, ReviewResponse } from "@/types/db";
import { ReplyComposer } from "./reply-composer";
import { NoteEditor } from "./note-editor";
import { SharePanel } from "./share-panel";
import { siteOrigin } from "@/lib/request";
import { growthReady } from "@/lib/auth";
import { languageName } from "@/lib/i18n/public";
import { followUpMessage, whatsappLink } from "@/lib/whatsapp";
import { flagForFollowUp, reopenComplaint } from "@/app/actions/growth";
import { ResolveForm } from "@/components/app/growth-forms";
import { MessageCircle, Phone } from "lucide-react";
import { limitFor } from "@/lib/ai/cost-policy";

export const metadata: Metadata = { title: "Review" };

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </div>
  );
}

export default async function ReviewPage({ params }: PageProps<"/reviews/[id]">) {
  const { id } = await params;
  const ws = await requireWorkspace();
  const supabase = await createClient();
  const { data: r } = await supabase.from("reviews").select("*, campaign:campaigns(id, name)").eq("id", id).eq("business_id", ws.business.id).maybeSingle();
  if (!r) notFound();
  const review = r as Review & { campaign: { id: string; name: string } | null };
  const [{ data: answers }, { data: conv }, { data: analysis }, { data: responses }, { data: testimonial }, { data: insightLinks }, { data: shareRow }] = await Promise.all([
    supabase.from("review_answers").select("*").eq("review_id", id).order("position"),
    supabase.from("review_conversations").select("messages").eq("review_id", id).maybeSingle(),
    supabase.from("review_ai_analyses").select("*").eq("review_id", id).maybeSingle(),
    supabase.from("review_responses").select("*").eq("review_id", id).order("created_at", { ascending: false }),
    supabase.from("testimonials").select("id, status").eq("review_id", id).maybeSingle(),
    supabase.from("insight_reviews").select("insight:business_insights(id, title)").eq("review_id", id),
    supabase.from("review_shares").select("token, quote, attribution, revoked_at").eq("review_id", id).maybeSingle(),
  ]);
  const ready = growthReady(ws);
  // Owner/admin only (RLS); members get no row back.
  const { data: contactRow } = ready && review.contact_requested
    ? await supabase.from("review_contacts").select("phone, created_at").eq("review_id", id).maybeSingle()
    : { data: null };
  const contact = contactRow as { phone: string; created_at: string } | null;
  const a = analysis as ReviewAnalysis | null;
  const messages = ((conv?.messages ?? []) as ConversationMessage[]);
  const insights = ((insightLinks ?? []) as unknown as { insight: { id: string; title: string } | null }[]).map((x) => x.insight).filter(Boolean) as { id: string; title: string }[];
  const canUpgradeAnalysis = ws.can("ai_analysis") && isOpenAIConfigured && (!a || a.provider === "fallback");
  const suggestedTone = review.sentiment === "negative" ? "apologetic" : review.sentiment === "positive" ? "appreciative" : "professional";
  // Default share text: the customer's longest written answer or chat message (their exact words).
  const longest = [
    ...((answers ?? []) as ReviewAnswer[]).filter((x) => x.question_kind !== "yes_no").map((x) => x.answer),
    ...messages.filter((m) => m.role === "customer").map((m) => m.content),
  ].sort((x, y) => y.length - x.length)[0] ?? "";
  const defaultQuote = longest.length > 600 ? longest.slice(0, longest.lastIndexOf(" ", 600)) : longest;
  const share = shareRow as { token: string; quote: string; attribution: "first_name" | "anonymous"; revoked_at: string | null } | null;
  const shareUrl = share ? (await siteOrigin()) + "/s/" + share.token : "";
  const positiveEnough = review.sentiment === "positive" || (review.rating ?? 0) >= 4;

  return (
    <>
      <Link href="/reviews" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Reviews</Link>
      <PageHeader
        title={review.customer_name || "Anonymous customer"}
        description={
          <>
            {formatDateTime(review.created_at)}
            {review.campaign && <> · <Link href={`/campaigns/${review.campaign.id}`} className="hover:underline">{review.campaign.name}</Link></>}
            {review.mode === "conversation" && " · Conversation"}
            {review.input_method === "voice" && " · Voice note (transcribed)"}
            {review.language && review.language !== "en" && ` · Written in ${languageName(review.language)}`}
            {review.is_archived && " · Archived"}
          </>
        }
        actions={
          <>
            <ActionButton size="sm" variant="outline" action={setReviewArchived.bind(null, id, !review.is_archived)}>
              {review.is_archived ? <><ArchiveRestore /> Restore</> : <><Archive /> Archive</>}
            </ActionButton>
            {ws.isManager && (
              <ActionButton
                size="sm"
                variant="ghost"
                action={deleteReview.bind(null, id)}
                confirm={{ title: "Delete this review permanently?", description: "Only delete spam or abusive submissions. To keep genuine negative feedback out of insights, archive it instead. Deleting doesn't refund this month's usage.", confirmLabel: "Delete review", destructive: true }}
              >
                <Trash2 /> Delete
              </ActionButton>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          <Section title="Customer feedback" description="Exactly as the customer submitted it.">
            <div className="grid gap-4">
              {review.rating && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground">{RATING_PROMPT}</p>
                  <Stars rating={review.rating} className="text-lg" />
                </div>
              )}
              {review.mode === "conversation" ? (
                <div className="grid gap-2">
                  {messages.map((m, i) => (
                    <div key={i} className={m.role === "assistant" ? "text-sm text-muted-foreground" : "rounded-lg bg-muted/60 px-3 py-2 text-sm"}>
                      <span className="mr-1 text-xs font-medium">{m.role === "assistant" ? "Assistant:" : "Customer:"}</span>
                      {m.content}
                    </div>
                  ))}
                </div>
              ) : (
                ((answers ?? []) as ReviewAnswer[]).map((ans) => (
                  <div key={ans.id}>
                    <p className="text-xs font-medium text-muted-foreground">{ans.question_prompt}</p>
                    <p className="mt-0.5 whitespace-pre-line text-sm">{ans.question_kind === "yes_no" ? (ans.answer === "yes" ? "Yes" : "No") : ans.answer}</p>
                  </div>
                ))
              )}
              {!review.content && !review.rating && <p className="text-sm text-muted-foreground">No written feedback.</p>}
            </div>
          </Section>

          <Section title="Suggested response" description={`Draft a reply to send through your own channel. AI drafts: ${limitFor("responses", ws.entitlements.plan_code).max} every 30 days on your plan.`}>
            <ReplyComposer reviewId={id} aiAllowed={ws.can("ai_responses") && isOpenAIConfigured} suggestedTone={suggestedTone} />
            {(responses ?? []).length > 0 && (
              <div className="mt-5 grid gap-3 border-t pt-4">
                <p className="text-xs font-medium text-muted-foreground">Saved responses</p>
                {((responses ?? []) as ReviewResponse[]).map((resp) => (
                  <div key={resp.id} className="rounded-lg border p-3">
                    <p className="whitespace-pre-line text-sm">{resp.content}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="outline">{resp.source === "ai" ? `AI draft · ${resp.tone}` : "Written by you"}</Badge>
                      {formatDateTime(resp.created_at)}
                      <span className="ml-auto flex gap-1">
                        <CopyButton text={resp.content} />
                        <ActionButton size="sm" variant="ghost" action={deleteReply.bind(null, resp.id, id)}><Trash2 /></ActionButton>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>

        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          {ready && (review.attention_status || review.contact_requested) && (
            <Section
              title={review.attention_status === "resolved" ? "Follow-up: resolved" : review.attention_status === "open" ? "Needs attention" : "Customer asked to be contacted"}
              description={
                review.attention_status === "open"
                  ? review.attention_reason === "low_rating" ? "Low rating. Reaching out quickly often turns this around." : "The feedback reads as negative."
                  : review.attention_status === "resolved" ? `Resolved ${formatDateTime(review.resolved_at ?? null)}` : undefined
              }
              className={review.attention_status === "open" ? "border-amber-300" : undefined}
            >
              <div className="grid gap-4 text-sm">
                {review.contact_requested && (
                  contact ? (
                    <div className="grid gap-2">
                      <p>
                        The customer agreed to be contacted on <strong className="tabular-nums">{contact.phone}</strong>.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={whatsappLink(contact.phone, followUpMessage({ customerName: review.customer_name, businessName: ws.business.name, negative: review.attention_status === "open" || review.sentiment === "negative" }))}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#25D366] px-3 text-sm font-medium text-white hover:opacity-90"
                        >
                          <MessageCircle className="size-4" /> Open WhatsApp
                        </a>
                        <a href={`tel:${contact.phone}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-sm hover:bg-muted">
                          <Phone className="size-4" /> Call
                        </a>
                      </div>
                      <p className="text-xs text-muted-foreground">WhatsApp opens with a suggested message. Edit it and press send yourself. Nothing is sent automatically.</p>
                    </div>
                  ) : (
                    <p className="text-muted-foreground">The customer agreed to be contacted. Only the owner or an admin can see their number.</p>
                  )
                )}
                {review.attention_status === "open" && <ResolveForm reviewId={id} />}
                {review.attention_status === "resolved" && (
                  <div className="grid gap-2">
                    {review.resolution_note && <p className="rounded-lg bg-muted/60 px-3 py-2 whitespace-pre-line">{review.resolution_note}</p>}
                    <div><ActionButton size="sm" variant="outline" action={reopenComplaint.bind(null, id)}>Reopen</ActionButton></div>
                  </div>
                )}
                {!review.attention_status && (
                  <div><ActionButton size="sm" variant="outline" action={flagForFollowUp.bind(null, id)}>Track as follow-up</ActionButton></div>
                )}
              </div>
            </Section>
          )}
          {ready && !review.attention_status && !review.contact_requested && review.sentiment === "mixed" && (
            <div className="-mt-2 text-right">
              <ActionButton size="sm" variant="ghost" action={flagForFollowUp.bind(null, id)}>Track as follow-up</ActionButton>
            </div>
          )}
          <Section
            title="Analysis"
            description={a ? <SourceNote provider={a.provider} /> : undefined}
            actions={canUpgradeAnalysis ? <ActionButton size="sm" variant="outline" action={reanalyzeReview.bind(null, id)}><Sparkles /> {a ? "Analyse with AI" : "Analyse"}</ActionButton> : undefined}
          >
            {!a ? (
              <p className="text-sm text-muted-foreground">{review.analysis_status === "failed" ? "Analysis failed. Use “Analyse now” on the Reviews page to retry." : "Analysis is in progress. Refresh in a moment."}</p>
            ) : (
              <div className="grid gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <SentimentBadge sentiment={a.sentiment} />
                  <span className="text-xs text-muted-foreground">Confidence: {a.confidence}</span>
                </div>
                {a.summary && <p className="text-sm">{a.summary}</p>}
                {a.topics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {a.topics.map((t) => <span key={t.name} className="rounded border px-1.5 py-0.5 text-xs">{t.name} · {t.sentiment}</span>)}
                  </div>
                )}
                <List title="Compliments" items={a.compliments} />
                <List title="Complaints" items={a.complaints} />
                <List title="Experience issues" items={a.experience_issues} />
                <List title="Opportunities" items={a.opportunities} />
                {a.categories.length > 0 && (
                  <p className="text-xs text-muted-foreground">Scorecard: {a.categories.map((c) => `${CATEGORY_LABEL[c.category]} (${c.sentiment})`).join(", ")}</p>
                )}
                {a.provider === "fallback" && !ws.can("ai_analysis") && (
                  <p className="text-xs text-muted-foreground">Basic analysis uses keyword matching. <Link href="/billing" className="text-primary">Pro</Link> adds AI sentiment, summaries and topics.</p>
                )}
              </div>
            )}
          </Section>

          {insights.length > 0 && (
            <Section title="Used as evidence in">
              <ul className="grid gap-1.5 text-sm">
                {insights.map((i) => (
                  <li key={i.id}><Link href={`/insights/${i.id}`} className="inline-flex items-center gap-1.5 hover:underline"><Lightbulb className="size-3.5 text-muted-foreground" /> {i.title}</Link></li>
                ))}
              </ul>
            </Section>
          )}

          <Section title="Share publicly" description="Post this review on social media.">
            {review.share_consent ? (
              <SharePanel
                reviewId={id}
                content={review.content}
                defaultQuote={defaultQuote}
                firstName={review.customer_name?.trim().split(/\s+/)[0] || null}
                businessName={ws.business.name}
                rating={review.rating}
                canManage={ws.isManager}
                existing={share ? { url: shareUrl, token: share.token, quote: share.quote, attribution: share.attribution, active: !share.revoked_at } : null}
              />
            ) : (
              <p className="text-sm text-muted-foreground">This customer didn&apos;t tick &ldquo;you may share my feedback publicly&rdquo;, so it can&apos;t be shared. Only reviews submitted with that permission can be posted.</p>
            )}
          </Section>

          {positiveEnough && review.content && (
            <Section title="Testimonial">
              {testimonial ? (
                <Link href="/reviews/testimonials" className="text-sm text-primary">In testimonials ({String(testimonial.status).replace("_", " ")}) →</Link>
              ) : ws.can("testimonials") ? (
                <ActionButton size="sm" variant="outline" action={createTestimonial.bind(null, id, undefined)}><Quote /> Consider as testimonial</ActionButton>
              ) : (
                <p className="text-xs text-muted-foreground">Testimonial management is on the <Link href="/billing" className="text-primary">Pro plan</Link>.</p>
              )}
            </Section>
          )}

          <Section title="Internal note">
            <NoteEditor reviewId={id} initial={review.internal_note ?? ""} />
          </Section>
        </div>
      </div>
    </>
  );
}
