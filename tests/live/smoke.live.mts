/**
 * Live smoke test against a REAL Supabase project and a running app.
 *
 *   npm run dev            (in another terminal)
 *   npm run test:live      (reads .env.local)
 *
 * It creates a throwaway confirmed user (no email is sent), a business and a
 * campaign, then exercises the public review page and APIs, usage counting,
 * RLS, analysis and review sharing. Everything it creates is deleted at the
 * end, even if a step fails. Set BASE_URL to test a deployed site.
 */
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!;
const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY)!;
if (!url || !anonKey || !serviceKey) throw new Error("Supabase env vars missing (.env.local)");

const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
let passed = 0;
let failed = 0;
function ok(name: string, cond: boolean, detail = "") {
  if (cond) passed++;
  else failed++;
  console.log(`  ${cond ? "✓" : "✗"} ${name}${cond || !detail ? "" : " — " + detail}`);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const email = `smoke-${Date.now()}@example.com`;
const password = randomUUID();
let userId: string | null = null;
let businessId: string | null = null;

async function main() {
  const res = await fetch(BASE).catch(() => null);
  if (!res) throw new Error(`App not reachable at ${BASE}. Start it with npm run dev.`);

  console.log("Account & onboarding");
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Smoke Test" } });
  userId = created.data.user?.id ?? null;
  ok("test user created", !!userId, created.error?.message);
  const user = createClient(url, anonKey, { auth: { persistSession: false } });
  const signIn = await user.auth.signInWithPassword({ email, password });
  ok("sign in with password", !signIn.error, signIn.error?.message);
  const prof = await user.from("profiles").select("full_name").eq("id", userId!).single();
  ok("profile created by signup trigger", prof.data?.full_name === "Smoke Test", prof.error?.message);

  const biz = await user.rpc("create_business", { p_name: "Smoke Test Kitchen", p_business_type: "business", p_industry: "Restaurant" } as never);
  businessId = biz.data as string | null;
  ok("create_business", !!businessId, biz.error?.message);
  const ent = await user.rpc("business_entitlements", { p_business: businessId } as never);
  const e = ent.data as { plan_code: string; review_limit: number; reviews_used: number } | null;
  ok("starts on Free with 30 reviews", e?.plan_code === "free" && e.review_limit === 30 && e.reviews_used === 0, JSON.stringify(e ?? ent.error));

  const camp = await user.from("campaigns").insert({ business_id: businessId, name: "Smoke campaign", purpose: "general", ask_rating: true }).select("id, slug").single();
  ok("campaign created under RLS", !!camp.data, camp.error?.message);
  const q = await user.from("campaign_questions").insert({ campaign_id: camp.data!.id, business_id: businessId, prompt: "What did you like?", kind: "long_text", position: 0 }).select("id").single();
  ok("question added", !!q.data, q.error?.message);
  const second = await user.from("campaigns").insert({ business_id: businessId, name: "Second", purpose: "general", status: "active" }).select("id");
  ok("Free plan blocks a 2nd active campaign", !!second.error);

  console.log("Public review page & submission");
  const slug = camp.data!.slug as string;
  const page = await fetch(`${BASE}/r/${slug}`);
  const html = await page.text();
  ok("public page renders", page.status === 200 && html.includes("Smoke Test Kitchen"), `status ${page.status}`);
  const visit = await fetch(`${BASE}/api/public/r/${slug}/visit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source: "qr" }) });
  ok("visit recorded", visit.ok, `status ${visit.status}`);
  const quote = "The pepper soup was hot and tasty and the waiter was very patient with us";
  const body = { submission_id: randomUUID(), mode: "form", customer_name: "Tunde Bakare", rating: 5, answers: [{ question_id: q.data!.id, answer: quote }], share_consent: true, source: "qr" };
  const sub = await fetch(`${BASE}/api/public/r/${slug}/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  ok("review submitted through the API", sub.ok, `${sub.status} ${await sub.clone().text()}`);
  const again = await fetch(`${BASE}/api/public/r/${slug}/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  ok("resubmitting the same submission is harmless", again.ok);

  const usage = await user.rpc("business_entitlements", { p_business: businessId } as never);
  ok("usage counted once (visits never count)", (usage.data as { reviews_used: number }).reviews_used === 1, JSON.stringify(usage.data));
  const reviews = await user.from("reviews").select("id, share_consent, content, analysis_status, sentiment").eq("business_id", businessId!);
  ok("owner sees exactly 1 review", reviews.data?.length === 1, reviews.error?.message);
  const review = reviews.data![0];
  ok("customer consent stored", review.share_consent === true);

  let analysed = review.analysis_status === "done";
  for (let i = 0; i < 15 && !analysed; i++) {
    await sleep(1000);
    const r = await user.from("reviews").select("analysis_status, sentiment").eq("id", review.id).single();
    analysed = r.data?.analysis_status === "done";
    if (analysed) review.sentiment = r.data!.sentiment;
  }
  ok("review analysed in the background (rule-based without OpenAI)", analysed, "still pending after 15s");
  ok("sentiment is positive", review.sentiment === "positive", String(review.sentiment));

  const anon = createClient(url, anonKey, { auth: { persistSession: false } });
  const leak = await anon.from("reviews").select("id").eq("business_id", businessId!);
  ok("anonymous visitors can't read reviews", (leak.data ?? []).length === 0);

  console.log("Review sharing");
  const fake = await user.from("review_shares").insert({ business_id: businessId, review_id: review.id, quote: "Best restaurant in Nigeria" }).select("token");
  ok("invented quote rejected", !!fake.error);
  const share = await user.from("review_shares").insert({ business_id: businessId, review_id: review.id, quote: "the pepper soup was hot and tasty" }).select("token, display_name").single();
  ok("verbatim share created, first name only", share.data?.display_name === "Tunde", share.error?.message ?? JSON.stringify(share.data));
  const token = share.data?.token as string;
  const card = await fetch(`${BASE}/s/${token}`);
  const cardHtml = await card.text();
  ok("public share page renders", card.status === 200 && cardHtml.includes("pepper soup") && !cardHtml.includes("Bakare"), `status ${card.status}`);
  ok("share page has a preview image tag", /og:image/.test(cardHtml));
  const img = await fetch(`${BASE}/s/${token}/image`);
  ok("square share image is a PNG", img.ok && img.headers.get("content-type") === "image/png", `${img.status} ${img.headers.get("content-type")}`);
  await user.from("review_shares").update({ revoked_at: new Date().toISOString() }).eq("review_id", review.id);
  const gone = await fetch(`${BASE}/s/${token}`);
  ok("stopped share returns 404", gone.status === 404, `status ${gone.status}`);

  console.log("Pages require sign-in");
  const dash = await fetch(`${BASE}/dashboard`, { redirect: "manual" });
  ok("dashboard redirects signed-out visitors to login", [302, 307].includes(dash.status) && (dash.headers.get("location") ?? "").includes("/login"), `status ${dash.status}`);
}

async function cleanup() {
  // Business first (owner_id is ON DELETE RESTRICT), which cascades to everything it owns.
  if (businessId) {
    const { error } = await admin.from("businesses").delete().eq("id", businessId);
    if (error) console.log("  cleanup: business delete failed:", error.message);
  }
  if (userId) {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) console.log("  cleanup: user delete failed:", error.message);
  }
  console.log(`  cleanup done (test user ${email} and its business removed)`);
}

try {
  await main();
} catch (e) {
  failed++;
  console.log("  ✗ aborted:", e instanceof Error ? e.message : e);
} finally {
  await cleanup();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
