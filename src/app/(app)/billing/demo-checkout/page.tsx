import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FlaskConical } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { serverEnv } from "@/lib/server-env";
import { formatNaira } from "@/lib/plans";
import { ActionButton } from "@/components/app/action-button";
import { completeDemoPayment } from "@/app/actions/billing";

export const metadata: Metadata = { title: "Demo checkout" };
export const dynamic = "force-dynamic";

export default async function DemoCheckout({ searchParams }: PageProps<"/billing/demo-checkout">) {
  if (!serverEnv.billingDemoMode) notFound();
  const ws = await requireWorkspace();
  const sp = await searchParams;
  const reference = typeof sp.reference === "string" ? sp.reference : "";
  const supabase = await createClient();
  const { data: tx } = await supabase
    .from("payment_transactions")
    .select("reference, amount_kobo, status, provider, plan:subscription_plans(name)")
    .eq("reference", reference)
    .eq("business_id", ws.business.id)
    .eq("provider", "demo")
    .maybeSingle();
  if (!tx) notFound();
  const plan = (tx.plan as unknown as { name: string } | null)?.name ?? "plan";

  return (
    <div className="mx-auto max-w-md py-10">
      <div className="rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/60 p-6">
        <p className="flex items-center gap-2 text-sm font-semibold text-amber-900"><FlaskConical className="size-4" /> Simulated checkout. No money is charged.</p>
        <p className="mt-1 text-xs text-amber-900/80">Demo billing mode is on (BILLING_DEMO_MODE). This page stands in for the payment provider, so you can test the whole upgrade flow, including server-side verification.</p>
        <div className="mt-5 rounded-lg bg-background p-4 text-sm">
          <p className="flex justify-between"><span className="text-muted-foreground">Plan</span><span>{plan}</span></p>
          <p className="flex justify-between"><span className="text-muted-foreground">Amount</span><span>{formatNaira(tx.amount_kobo)}</span></p>
          <p className="flex justify-between"><span className="text-muted-foreground">Reference</span><span className="font-mono text-xs">{tx.reference}</span></p>
        </div>
        {tx.status === "pending" ? (
          <div className="mt-5 grid gap-2">
            <ActionButton action={completeDemoPayment.bind(null, reference, "success")}>Simulate successful payment</ActionButton>
            <ActionButton variant="outline" action={completeDemoPayment.bind(null, reference, "failed")}>Simulate failed payment</ActionButton>
          </div>
        ) : (
          <p className="mt-5 text-sm">This payment is already {tx.status}.</p>
        )}
      </div>
    </div>
  );
}
