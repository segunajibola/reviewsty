import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { activateFromVerifiedPayment, type ActivationResult } from "@/lib/billing/service";
import { isServiceRoleConfigured } from "@/lib/server-env";
import { formatDate } from "@/lib/format";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Payment" };
export const dynamic = "force-dynamic";

/**
 * Landing page after checkout. The query string is never trusted: we look the
 * reference up (RLS limits it to this user's business) and verify it with the
 * provider on the server before changing the plan.
 */
export default async function BillingCallback({ searchParams }: PageProps<"/billing/callback">) {
  const ws = await requireWorkspace();
  const sp = await searchParams;
  const reference = typeof sp.reference === "string" ? sp.reference : typeof sp.trxref === "string" ? sp.trxref : "";
  let result: ActivationResult = { status: "failed", reason: "Missing payment reference." };

  if (reference && isServiceRoleConfigured) {
    const supabase = await createClient();
    const { data: tx } = await supabase.from("payment_transactions").select("id").eq("reference", reference).eq("business_id", ws.business.id).maybeSingle();
    result = tx ? await activateFromVerifiedPayment(reference) : { status: "failed", reason: "We couldn't find this payment for your business." };
  } else if (!isServiceRoleConfigured) {
    result = { status: "failed", reason: "Billing isn't configured on this server." };
  }

  const view = {
    activated: { icon: CheckCircle2, color: "text-emerald-600", title: "Payment confirmed", body: result.status === "activated" ? `You're now on ${result.planName} until ${formatDate(result.periodEnd)}.` : "" },
    already_processed: { icon: CheckCircle2, color: "text-emerald-600", title: "Payment already confirmed", body: result.status === "already_processed" ? `Your ${result.planName} plan is active.` : "" },
    pending: { icon: Clock, color: "text-amber-600", title: "Payment still processing", body: "We haven't received confirmation from the payment provider yet. Your plan updates automatically once it does. Refresh this page in a minute." },
    failed: { icon: XCircle, color: "text-red-600", title: "Payment not completed", body: result.status === "failed" ? `${result.reason} You have not been upgraded.` : "" },
  }[result.status];
  const Icon = view.icon;

  return (
    <div className="mx-auto max-w-md py-12 text-center">
      <Icon className={`mx-auto size-12 ${view.color}`} />
      <h1 className="mt-4 text-xl font-semibold">{view.title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{view.body}</p>
      <div className="mt-6 flex justify-center gap-2">
        <Link href="/billing" className={buttonVariants({ variant: "outline" })}>Back to billing</Link>
        {result.status === "pending" && <Link href={`/billing/callback?reference=${encodeURIComponent(reference)}`} className={buttonVariants()}>Check again</Link>}
        {(result.status === "activated" || result.status === "already_processed") && <Link href="/dashboard" className={buttonVariants()}>Go to dashboard</Link>}
      </div>
    </div>
  );
}
