import Link from "next/link";
import { requirePlatformAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatNaira } from "@/lib/plans";
import { formatDate } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { selectClass } from "@/components/form";
import { MigrationNotice, PageHeader } from "@/components/app/bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const dynamic = "force-dynamic";
const PAGE = 50;

type Row = {
  id: string; name: string; industry: string; owner_email: string; created_at: string; plan_code: string; subscription_status: string | null;
  current_period_end: string | null; reviews_this_month: number; review_limit: number; reviews_total: number; last_review_at: string | null; revenue_kobo: number;
};

export default async function AdminBusinesses({ searchParams }: PageProps<"/admin/businesses">) {
  await requirePlatformAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const plan = typeof sp.plan === "string" && /^[a-z0-9_]{2,32}$/.test(sp.plan) ? sp.plan : "";
  const near = sp.near === "1";
  const page = Math.max(1, Number(sp.page) || 1);
  const { data, error } = await createAdminClient().rpc("platform_businesses" as never, {
    p_search: q || null,
    p_plan: plan || null,
    p_limit: near ? 200 : PAGE + 1,
    p_offset: near ? 0 : (page - 1) * PAGE,
  } as never);
  if (error) return <><PageHeader title="Businesses" /><MigrationNotice /></>;
  let rows = (data ?? []) as Row[];
  if (near) rows = rows.filter((r) => r.review_limit > 0 && r.reviews_this_month >= r.review_limit * 0.8);
  const hasMore = !near && rows.length > PAGE;
  rows = rows.slice(0, PAGE);
  const qs = (p: number) => `/admin/businesses?${new URLSearchParams({ ...(q ? { q } : {}), ...(plan ? { plan } : {}), page: String(p) })}`;

  return (
    <>
      <PageHeader title="Businesses" description="Search by business name or owner email. Customer feedback content is not shown here." />
      <form className="mb-4 flex flex-wrap gap-2" action="/admin/businesses">
        <Input name="q" defaultValue={q} placeholder="Name or email" className="h-8 w-64" aria-label="Search" />
        <select name="plan" defaultValue={plan} className={selectClass + " h-8 w-auto"} aria-label="Plan">
          <option value="">All plans</option>
          <option value="free">Free</option>
          <option value="pro">Pro</option>
          <option value="business">Business</option>
        </select>
        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="near" value="1" defaultChecked={near} /> Near limit</label>
        <Button type="submit" size="sm">Filter</Button>
      </form>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Business</TableHead><TableHead>Owner</TableHead><TableHead>Plan</TableHead><TableHead>This month</TableHead><TableHead>Total</TableHead><TableHead>Last review</TableHead><TableHead>Revenue</TableHead><TableHead>Joined</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell><Link href={`/admin/businesses/${r.id}`} className="font-medium hover:underline">{r.name}</Link><p className="text-xs text-muted-foreground">{r.industry}</p></TableCell>
                <TableCell className="text-xs">{r.owner_email}</TableCell>
                <TableCell className="capitalize">{r.plan_code}{r.plan_code !== "free" && !r.current_period_end ? <span className="block text-xs text-muted-foreground normal-case">no end date</span> : null}</TableCell>
                <TableCell className="tabular-nums">{r.reviews_this_month}/{r.review_limit}</TableCell>
                <TableCell className="tabular-nums">{r.reviews_total}</TableCell>
                <TableCell className="text-xs">{r.last_review_at ? formatDate(r.last_review_at) : "—"}</TableCell>
                <TableCell className="tabular-nums">{r.revenue_kobo ? formatNaira(r.revenue_kobo) : "—"}</TableCell>
                <TableCell className="text-xs">{formatDate(r.created_at)}</TableCell>
              </TableRow>
            ))}
            {!rows.length && <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground">No businesses match.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      {!near && (page > 1 || hasMore) && (
        <div className="mt-4 flex gap-2">
          {page > 1 && <Link href={qs(page - 1)} className="text-sm underline">Previous</Link>}
          {hasMore && <Link href={qs(page + 1)} className="text-sm underline">Next</Link>}
        </div>
      )}
    </>
  );
}
