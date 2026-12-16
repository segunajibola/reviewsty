import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { addOneMonth, classifyChange, periodForPayment } from "@/lib/billing/periods";
import { verifyPaystackSignature } from "@/lib/billing/providers/paystack";

test("addOneMonth clamps to the end of shorter months", () => {
  assert.equal(addOneMonth(new Date("2026-01-31T10:00:00Z")).toISOString(), "2026-02-28T10:00:00.000Z");
  assert.equal(addOneMonth(new Date("2028-01-31T10:00:00Z")).toISOString(), "2028-02-29T10:00:00.000Z");
  assert.equal(addOneMonth(new Date("2026-12-15T00:00:00Z")).toISOString(), "2027-01-15T00:00:00.000Z");
});

test("periodForPayment: renewals extend, upgrades and lapsed plans start now", () => {
  const now = new Date("2026-12-16T00:00:00Z");
  const end = new Date("2026-12-30T00:00:00Z");
  assert.equal(periodForPayment({ now, currentPlanId: "pro", currentPeriodEnd: end, paidPlanId: "pro" }).start, end);
  assert.equal(periodForPayment({ now, currentPlanId: "pro", currentPeriodEnd: end, paidPlanId: "business" }).start, now);
  assert.equal(periodForPayment({ now, currentPlanId: "pro", currentPeriodEnd: new Date("2026-12-01T00:00:00Z"), paidPlanId: "pro" }).start, now);
  assert.equal(periodForPayment({ now, currentPlanId: null, currentPeriodEnd: null, paidPlanId: "pro" }).end.toISOString(), "2027-01-16T00:00:00.000Z");
});

test("classifyChange", () => {
  assert.equal(classifyChange(0, 500000, false, false), "upgrade");
  assert.equal(classifyChange(1500000, 500000, false, true), "downgrade");
  assert.equal(classifyChange(500000, 500000, true, true), "same");
  assert.equal(classifyChange(500000, 500000, true, false), "renew");
});

test("Paystack webhook signature: HMAC-SHA512 of the raw body", () => {
  const secret = "sk_test_abc";
  const body = JSON.stringify({ event: "charge.success", data: { reference: "il_1" } });
  const good = createHmac("sha512", secret).update(body).digest("hex");
  assert.equal(verifyPaystackSignature(body, good, secret), true);
  assert.equal(verifyPaystackSignature(body + " ", good, secret), false, "tampered body");
  assert.equal(verifyPaystackSignature(body, good.slice(0, -2) + "00", secret), false);
  assert.equal(verifyPaystackSignature(body, null, secret), false);
  assert.equal(verifyPaystackSignature(body, good, ""), false, "no secret -> always rejected");
});
