import { test } from "node:test";
import assert from "node:assert/strict";
import { auditEnv, looksSecret } from "@/lib/env-audit";

// Fake, obviously-not-real values only.
const ok = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fake",
  SUPABASE_SERVICE_ROLE_KEY: "sb_secret_fake",
  APP_SECRET: "fake-app-secret",
};

const fakeJwt = (role: string) =>
  ["e30", Buffer.from(JSON.stringify({ role })).toString("base64url"), "sig"].join(".");

test("a correct setup has no errors or warnings", () => {
  assert.deepEqual(auditEnv(ok), { errors: [], warnings: [] });
  const legacy = { ...ok, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: undefined, NEXT_PUBLIC_SUPABASE_ANON_KEY: fakeJwt("anon") };
  assert.deepEqual(auditEnv(legacy).errors, []);
});

test("secrets with the NEXT_PUBLIC_ prefix are errors", () => {
  const r = auditEnv({ ...ok, NEXT_PUBLIC_OPENAI_API_KEY: "x" });
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /NEXT_PUBLIC_OPENAI_API_KEY.*Rename it to OPENAI_API_KEY/);
  assert.equal(auditEnv({ ...ok, NEXT_PUBLIC_PAYSTACK_SECRET_KEY: "x" }).errors.length, 1);
});

test("a secret-looking value in a public variable is an error, and is never echoed", () => {
  const secret = "sb_secret_DO_NOT_PRINT";
  const r = auditEnv({ ...ok, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: secret });
  assert.equal(r.errors.length, 1);
  assert.ok(!r.errors[0].includes(secret));
  assert.equal(auditEnv({ ...ok, NEXT_PUBLIC_SUPABASE_ANON_KEY: fakeJwt("service_role") }).errors.length, 1);
});

test("removing the prefix from public Supabase values explains the fix", () => {
  const r = auditEnv({ SUPABASE_URL: "https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fake", SUPABASE_SERVICE_ROLE_KEY: "s", APP_SECRET: "a" });
  assert.equal(r.errors.length, 2);
  assert.match(r.errors[0], /NEXT_PUBLIC_SUPABASE_URL is missing but SUPABASE_URL is set.*rename it back/);
  assert.match(r.errors[1], /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is missing but SUPABASE_PUBLISHABLE_KEY is set/);
  assert.match(auditEnv({}).errors[0], /NEXT_PUBLIC_SUPABASE_URL is missing\. Copy it/);
  assert.match(auditEnv({ ...ok, NEXT_PUBLIC_SUPABASE_URL: "not a url" }).errors[0], /not a valid URL/);
});

test("warnings for missing server values, partial VAPID and unread names", () => {
  const w = auditEnv({ ...ok, SUPABASE_SERVICE_ROLE_KEY: undefined, APP_SECRET: "", VAPID_PRIVATE_KEY: "x", SITE_URL: "https://a.b" }).warnings;
  assert.equal(w.length, 4);
  assert.ok(w.some((s) => s.startsWith("SUPABASE_SERVICE_ROLE_KEY")));
  assert.ok(w.some((s) => s.startsWith("APP_SECRET")));
  assert.ok(w.some((s) => s.includes("VAPID_PUBLIC_KEY")));
  assert.ok(w.some((s) => s.includes("SITE_URL is set but the app reads NEXT_PUBLIC_SITE_URL")));
  assert.deepEqual(auditEnv({ ...ok, SUPABASE_SECRET_KEY: "s", SUPABASE_SERVICE_ROLE_KEY: undefined }).warnings, []);
  const vapid = { ...ok, VAPID_PUBLIC_KEY: "p", VAPID_PRIVATE_KEY: "k", VAPID_SUBJECT: "mailto:x@example.com" };
  assert.deepEqual(auditEnv(vapid).warnings, []);
});

test("looksSecret recognises key formats", () => {
  for (const v of ["sb_secret_x", "sk_live_x", "sk_test_x", "sk-proj-abcdefghijklmnop1234", "postgresql://u:p@h/db", fakeJwt("service_role")]) {
    assert.ok(looksSecret(v), v.slice(0, 8));
  }
  for (const v of ["sb_publishable_x", "https://example.supabase.co", fakeJwt("anon"), "Reviewsty", "BPublicVapidKey123"]) {
    assert.ok(!looksSecret(v), v.slice(0, 8));
  }
});
