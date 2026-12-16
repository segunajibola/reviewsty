import { NextResponse } from "next/server";
import { verifyPaystackSignature } from "@/lib/billing/providers/paystack";
import { handlePaystackEvent, type PaystackEvent } from "@/lib/billing/service";
import { isPaystackConfigured, isServiceRoleConfigured } from "@/lib/server-env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Paystack webhook. Set the URL in Paystack: <site>/api/webhooks/paystack.
 * The signature is checked against the raw body; every event is processed
 * idempotently and charge events are re-verified with the Paystack API.
 */
export async function POST(req: Request) {
  if (!isPaystackConfigured || !isServiceRoleConfigured) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const raw = await req.text();
  if (raw.length > 1_000_000) return NextResponse.json({ error: "too_large" }, { status: 413 });
  if (!verifyPaystackSignature(raw, req.headers.get("x-paystack-signature"))) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }
  let evt: PaystackEvent;
  try {
    evt = JSON.parse(raw) as PaystackEvent;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!evt?.event || typeof evt.data !== "object" || evt.data === null) return NextResponse.json({ ok: true, ignored: true });
  try {
    await handlePaystackEvent(evt);
  } catch (e) {
    console.error("[paystack-webhook]", evt.event, e instanceof Error ? e.message : e);
    // 500 makes Paystack retry; processing is idempotent.
    return NextResponse.json({ error: "processing_failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
