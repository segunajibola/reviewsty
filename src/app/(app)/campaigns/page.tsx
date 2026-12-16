import type { Metadata } from "next";
import { endOfToday } from "@/lib/format";
import Link from "next/link";
import { Megaphone, Plus } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, PageHeader } from "@/components/app/bits";
import { formatDate, pct } from "@/lib/format";

export const metadata: Metadata = { title: "Review Campaigns" };

type Row = { campaign_id: string; name: string; status: "active" | "paused"; created_at: string; visits: number; submissions: number; avg_rating: number | null };

export default async function CampaignsPage({ searchParams }: PageProps<"/campaigns">) {
  const ws = await requireWorkspace();
  const sp = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.rpc("analytics_campaigns", { p_business: ws.business.id, p_from: "2000-01-01", p_to: endOfToday() });
  const rows = (data ?? []) as Row[];
  const { campaign_limit, active_campaigns } = ws.entitlements;
  const atLimit = campaign_limit !== null && active_campaigns >= campaign_limit;

  return (
    <>
      <PageHeader
        title="Review Campaigns"
        description={
          campaign_limit === null
            ? "Each campaign has its own link, QR code and WhatsApp message."
            : `${active_campaigns} of ${campaign_limit} active campaign${campaign_limit === 1 ? "" : "s"} on the ${ws.entitlements.plan_name} plan. Paused campaigns don't count.`
        }
        actions={
          <Link href="/campaigns/new" className={buttonVariants()}>
            <Plus /> New campaign
          </Link>
        }
      />
      {sp.deleted && <p className="mb-4 rounded-lg border bg-muted/50 px-3 py-2 text-sm">Campaign deleted. Its reviews are kept.</p>}
      {atLimit && (
        <p className="mb-4 rounded-lg border bg-accent/40 px-3 py-2 text-sm">
          You&apos;re using all active campaigns on your plan. New campaigns can be created paused, or{" "}
          <Link href="/billing" className="font-medium text-primary">upgrade to Pro</Link> for unlimited campaigns.
        </p>
      )}
      {rows.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No campaigns yet"
          description="Create a campaign to get a review link and QR code you can share with customers."
          action={<Link href="/campaigns/new" className={buttonVariants()}><Plus /> Create campaign</Link>}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Campaign</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Submissions</TableHead>
                <TableHead className="text-right">Unique visits</TableHead>
                <TableHead className="text-right">Conversion</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.campaign_id}>
                  <TableCell>
                    <Link href={`/campaigns/${r.campaign_id}`} className="font-medium hover:underline">{r.name}</Link>
                  </TableCell>
                  <TableCell>
                    <Badge variant={r.status === "active" ? "default" : "outline"}>{r.status === "active" ? "Active" : "Paused"}</Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{Number(r.submissions)}</TableCell>
                  <TableCell className="text-right tabular-nums">{Number(r.visits)}</TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {Number(r.visits) >= 10 ? `${pct(Number(r.submissions), Number(r.visits))}%` : "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(r.created_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="border-t px-4 py-2 text-xs text-muted-foreground">
            Visits are unique visitors per day (link, QR or WhatsApp opens). They are never counted as reviews. Conversion is shown once a campaign has at least 10 visits.
          </p>
        </div>
      )}
    </>
  );
}
