/**
 * Paystack integration (https://paystack.com/docs/api/).
 * Server-only: uses the secret key. Payment success is NEVER trusted from the
 * browser; every activation calls verify() against Paystack's API.
 */
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/server-env";
import type { PaymentProvider, VerifiedPayment } from "./types";

const API = "https://api.paystack.co";

async function paystack<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${serverEnv.paystackSecretKey}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(20000),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => ({}))) as { status?: boolean; message?: string; data?: unknown };
  if (!res.ok || body.status === false) {
    throw new Error(`Paystack ${path} failed: ${body.message ?? res.status}`);
  }
  return body.data as T;
}

/** Verify the x-paystack-signature header (HMAC-SHA512 of the raw body). */
export function verifyPaystackSignature(rawBody: string, signature: string | null, secret = serverEnv.paystackSecretKey) {
  if (!signature || !secret) return false;
  const expected = Buffer.from(createHmac("sha512", secret).update(rawBody).digest("hex"));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export const paystackProvider: PaymentProvider = {
  id: "paystack",

  async initialize(input) {
    const data = await paystack<{ authorization_url: string }>("/transaction/initialize", {
      method: "POST",
      body: JSON.stringify({
        email: input.email,
        amount: input.amountKobo,
        currency: input.currency,
        reference: input.reference,
        callback_url: input.callbackUrl,
        metadata: input.metadata,
        ...(input.providerPlanCode ? { plan: input.providerPlanCode } : {}),
      }),
    });
    return { authorizationUrl: data.authorization_url };
  },

  async verify(reference) {
    const data = await paystack<{
      status: string;
      amount: number;
      currency: string;
      reference: string;
      paid_at: string | null;
      customer?: { customer_code?: string };
    }>(`/transaction/verify/${encodeURIComponent(reference)}`);
    const status: VerifiedPayment["status"] =
      data.status === "success" ? "success" : data.status === "failed" ? "failed" : data.status === "abandoned" ? "abandoned" : "pending";
    return {
      reference: data.reference,
      status,
      amountKobo: data.amount,
      currency: data.currency,
      paidAt: data.paid_at,
      customerCode: data.customer?.customer_code ?? null,
      raw: data,
    };
  },

  async cancelRecurring(code, token) {
    if (!code || !token) return;
    await paystack("/subscription/disable", { method: "POST", body: JSON.stringify({ code, token }) });
  },
};
