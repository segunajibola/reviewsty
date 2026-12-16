/**
 * DEMO payment provider for local development without Paystack credentials.
 * Enabled only when BILLING_DEMO_MODE=true (and never in production unless
 * explicitly forced). The "checkout" is an in-app page clearly labelled as a
 * simulation; its result is recorded on the transaction row by the server,
 * and verify() reads it back from there — the same server-side path as a
 * real provider.
 */
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PaymentProvider } from "./types";

export const demoProvider: PaymentProvider = {
  id: "demo",
  async initialize(input) {
    return { authorizationUrl: `/billing/demo-checkout?reference=${encodeURIComponent(input.reference)}` };
  },
  async verify(reference) {
    const { data } = await createAdminClient()
      .from("payment_transactions")
      .select("reference, amount_kobo, currency, provider_response")
      .eq("reference", reference)
      .maybeSingle();
    const row = data as { reference: string; amount_kobo: number; currency: string; provider_response: { demo_result?: string } | null } | null;
    const result = row?.provider_response?.demo_result;
    return {
      reference,
      status: result === "success" ? "success" : result === "failed" ? "failed" : "pending",
      amountKobo: row?.amount_kobo ?? 0,
      currency: row?.currency ?? "NGN",
      paidAt: result === "success" ? new Date().toISOString() : null,
      customerCode: null,
      raw: { demo: true },
    };
  },
  async cancelRecurring() {},
};
