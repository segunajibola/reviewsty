/**
 * Database security + business-rule tests.
 *
 * Runs the REAL migrations in supabase/migrations inside PGlite (Postgres in
 * WASM) on a small Supabase stub. Queries run as `authenticated` / `anon` /
 * `service_role` with JWT claims, the way PostgREST runs them, so RLS, column
 * grants, triggers and SECURITY DEFINER functions are exercised for real.
 *
 * Run: npm run test:db
 */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const root = join(import.meta.dirname, "..", "..");
const db = new PGlite();

let passed = 0;
let failed = 0;
const failures: string[] = [];
function ok(name: string, cond: boolean, detail = "") {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    failures.push(`${name} ${detail}`);
    console.log(`  ✗ ${name} ${detail}`);
  }
}

type Row = Record<string, unknown>;
type Who = string | null | "service";

async function as(who: Who, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    if (who === "service") {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ role: "service_role" })]);
      await tx.exec(`set local role service_role`);
    } else if (who) {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: who, role: "authenticated" })]);
      await tx.exec(`set local role authenticated`);
    } else {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ role: "anon" })]);
      await tx.exec(`set local role anon`);
    }
    return tx.query<Row>(sql, params);
  });
}

async function attempt(who: Who, sql: string, params: unknown[] = []) {
  try {
    const res = await as(who, sql, params);
    return { error: null as string | null, rows: res.rows, affected: res.affectedRows ?? 0 };
  } catch (e) {
    return { error: (e as Error).message, rows: [] as Row[], affected: 0 };
  }
}

async function su(sql: string, params: unknown[] = []) {
  return (await db.query<Row>(sql, params)).rows;
}

async function createUser(email: string, name: string) {
  const rows = await su(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [
    email,
    JSON.stringify({ full_name: name }),
  ]);
  return rows[0].id as string;
}

async function createBusiness(uid: string, name: string) {
  const r = await attempt(uid, `select public.create_business($1, 'business', 'Restaurant', 'We cook', null, 'Lagos', null, null) as id`, [name]);
  if (r.error) throw new Error(r.error);
  return r.rows[0].id as string;
}

async function setPlan(businessId: string, code: string, periodEnd: string | null = "now() + interval '30 days'") {
  await su(
    `update public.subscriptions set plan_id = (select id from public.subscription_plans where code = $2),
       status = 'active', current_period_start = now(), current_period_end = ${periodEnd ?? "null"} where business_id = $1`,
    [businessId, code],
  );
}

function submit(slug: string, payload: Record<string, unknown>, fp: string | null = "fp-" + randomUUID()) {
  return attempt("service", `select public.submit_review($1, $2::jsonb, $3) as r`, [
    slug,
    JSON.stringify({ submission_id: randomUUID(), ...payload }),
    fp,
  ]);
}

async function main() {
  console.log("Loading Supabase stub + migrations into PGlite...");
  await db.exec(readFileSync(join(root, "tests/db/supabase-stub.sql"), "utf8"));
  const dir = join(root, "supabase/migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    try {
      await db.exec(readFileSync(join(dir, f), "utf8"));
      console.log(`  applied ${f}`);
    } catch (e) {
      console.error(`  FAILED ${f}: ${(e as Error).message}`);
      process.exit(1);
    }
  }

  const alice = await createUser("alice@test.local", "Alice");
  const bob = await createUser("bob@test.local", "Bob");
  const carol = await createUser("carol@test.local", "Carol");

  console.log("\nProfiles & onboarding");
  const prof = await su(`select full_name from public.profiles where id = $1`, [alice]);
  ok("profile auto-created on signup", prof[0]?.full_name === "Alice");
  const bizA = await createBusiness(alice, "Alice Kitchen");
  const bizB = await createBusiness(bob, "Bob Plumbing");
  const mem = await su(`select role from public.business_members where business_id = $1 and user_id = $2`, [bizA, alice]);
  ok("create_business makes caller the owner", mem[0]?.role === "owner");
  const sub = await su(`select p.code from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id where s.business_id = $1`, [bizA]);
  ok("new business starts on the free plan", sub[0]?.code === "free");
  let r = await attempt(alice, `select public.create_business('Second', 'business', 'Retail')`);
  ok("only one owned business per user", !!r.error && /already/i.test(r.error), r.error ?? "");
  r = await attempt(null, `select public.create_business('Anon', 'business', 'Retail')`);
  ok("anon cannot create a business", !!r.error);

  console.log("\nTenant isolation");
  r = await attempt(bob, `select * from public.businesses where id = $1`, [bizA]);
  ok("Bob cannot read Alice's business", r.rows.length === 0);
  r = await attempt(bob, `update public.businesses set name = 'Hacked' where id = $1 returning id`, [bizA]);
  ok("Bob cannot update Alice's business", r.rows.length === 0);
  r = await attempt(alice, `update public.businesses set owner_id = $2 where id = $1`, [bizA, bob]);
  ok("owner_id is not updatable (column grant)", !!r.error && /permission denied/i.test(r.error), r.error ?? "");
  r = await attempt(alice, `update public.businesses set name = 'Alice''s Kitchen' where id = $1 returning id`, [bizA]);
  ok("owner can update business profile", !r.error && r.rows.length === 1, r.error ?? "");
  r = await attempt(bob, `select * from public.profiles where id = $1`, [alice]);
  ok("users cannot read profiles outside their business", r.rows.length === 0);

  console.log("\nSubscriptions & billing are server-only");
  r = await attempt(alice, `update public.subscriptions set plan_id = (select id from public.subscription_plans where code = 'business') where business_id = $1`, [bizA]);
  ok("owner cannot change their own plan", !!r.error && /permission denied/i.test(r.error), r.error ?? "");
  r = await attempt(alice, `insert into public.payment_transactions (business_id, provider, reference, amount_kobo, status) values ($1, 'demo', 'x', 0, 'success')`, [bizA]);
  ok("owner cannot insert payment records", !!r.error);
  r = await attempt(alice, `insert into public.usage_records (business_id, period_start, reviews_count) values ($1, current_date, 0)`, [bizA]);
  ok("owner cannot write usage records", !!r.error);
  r = await attempt(alice, `select * from public.payment_events`);
  ok("payment_events not readable by users", !!r.error);
  r = await attempt(null, `select code, price_kobo from public.subscription_plans order by sort_order`);
  ok("plans are publicly readable (pricing page)", !r.error && r.rows.length === 3 && r.rows[1].price_kobo === 500000, r.error ?? "");
  r = await attempt(alice, `select public.business_entitlements($1) as e`, [bizA]);
  const ent = r.rows[0]?.e as { plan_code: string; review_limit: number; reviews_used: number } | undefined;
  ok("entitlements readable by members", ent?.plan_code === "free" && ent.review_limit === 30 && ent.reviews_used === 0, r.error ?? JSON.stringify(ent));
  r = await attempt(bob, `select public.business_entitlements($1)`, [bizA]);
  ok("entitlements not readable by non-members", !!r.error);

  console.log("\nCampaigns");
  r = await attempt(alice, `insert into public.campaigns (business_id, name) values ($1, 'Lunch feedback') returning id, slug`, [bizA]);
  ok("member can create a campaign", !r.error && r.rows.length === 1, r.error ?? "");
  const campA = r.rows[0]?.id as string;
  const slugA = r.rows[0]?.slug as string;
  ok("campaign gets a random public slug", /^[a-z0-9]{10}$/.test(slugA ?? ""));
  r = await attempt(alice, `insert into public.campaigns (business_id, name) values ($1, 'Second active') returning id`, [bizA]);
  ok("free plan: second ACTIVE campaign blocked", !!r.error && /active campaign/i.test(r.error), r.error ?? "");
  r = await attempt(alice, `insert into public.campaigns (business_id, name, status) values ($1, 'Paused one', 'paused') returning id`, [bizA]);
  ok("free plan: paused extra campaign allowed", !r.error, r.error ?? "");
  const campPaused = r.rows[0]?.id as string;
  r = await attempt(alice, `update public.campaigns set status = 'active' where id = $1`, [campPaused]);
  ok("free plan: activating a second campaign blocked", !!r.error);
  r = await attempt(bob, `insert into public.campaigns (business_id, name) values ($1, 'Sneaky') returning id`, [bizA]);
  ok("Bob cannot create campaigns in Alice's business", !!r.error);
  r = await attempt(bob, `select * from public.campaigns where business_id = $1`, [bizA]);
  ok("Bob cannot see Alice's campaigns", r.rows.length === 0);

  const qs = await attempt(
    alice,
    `insert into public.campaign_questions (campaign_id, business_id, position, prompt, kind, required) values
      ($1, $2, 0, 'What did you like most?', 'long_text', true),
      ($1, $2, 1, 'Would you recommend us?', 'yes_no', false) returning id`,
    [campA, bizA],
  );
  ok("member can add questions", !qs.error && qs.rows.length === 2, qs.error ?? "");
  const [q1, q2] = qs.rows.map((x) => x.id as string);
  const bCamp = await attempt(bob, `insert into public.campaigns (business_id, name) values ($1, 'Bob jobs') returning id, slug`, [bizB]);
  const campB = bCamp.rows[0].id as string;
  r = await attempt(bob, `insert into public.campaign_questions (campaign_id, business_id, prompt) values ($1, $2, 'Injected?')`, [campA, bizB]);
  ok("cannot attach a question to another business's campaign", !!r.error);

  console.log("\nPublic boundary");
  r = await attempt(null, `select public.public_campaign($1)`, [slugA]);
  ok("anon cannot call public_campaign directly (server only)", !!r.error);
  r = await attempt(null, `select public.submit_review($1, '{}'::jsonb, null)`, [slugA]);
  ok("anon cannot call submit_review directly", !!r.error);
  r = await attempt(alice, `select public.submit_review($1, '{}'::jsonb, null)`, [slugA]);
  ok("authenticated cannot call submit_review directly", !!r.error);
  r = await attempt(null, `select * from public.reviews`);
  ok("anon cannot read reviews", !!r.error);
  r = await attempt("service", `select public.public_campaign($1) as c`, [slugA]);
  const pub = r.rows[0]?.c as Record<string, unknown>;
  ok("public_campaign returns display data", pub?.business_name === "Alice's Kitchen" && (pub.questions as unknown[]).length === 2, r.error ?? "");
  ok("public_campaign hides branding on free plan", pub?.brand_color === null);
  ok("public_campaign: AI conversation off on free plan", pub?.conversation_enabled === false);

  console.log("\nSubmissions");
  r = await submit(slugA, { rating: 5, answers: [{ question_id: q1, answer: "The jollof was excellent" }, { question_id: q2, answer: "yes" }] });
  ok("valid submission succeeds", !r.error, r.error ?? "");
  const firstReview = (r.rows[0]?.r as { review_id: string })?.review_id;
  const rev = await su(`select content, rating, campaign_id from public.reviews where id = $1`, [firstReview]);
  ok("review stores customer answers", String(rev[0]?.content).includes("The jollof was excellent") && rev[0]?.rating === 5);
  const ans = await su(`select count(*)::int as n from public.review_answers where review_id = $1`, [firstReview]);
  ok("answers saved per question", ans[0]?.n === 2);
  let usage = await su(`select reviews_count from public.usage_records where business_id = $1`, [bizA]);
  ok("successful submission counted", usage[0]?.reviews_count === 1);

  r = await submit(slugA, { rating: 4, answers: [{ question_id: q2, answer: "yes" }] });
  ok("missing required answer rejected", !!r.error && /INVALID:required/.test(r.error), r.error ?? "");
  r = await submit(slugA, { answers: [{ question_id: q1, answer: "Good" }] });
  ok("rating required when campaign asks for it", !!r.error && /rating_required/.test(r.error), r.error ?? "");
  r = await submit(slugA, { rating: 9, answers: [{ question_id: q1, answer: "Good" }] });
  ok("rating outside 1-5 rejected", !!r.error && /rating/.test(r.error));
  r = await submit(slugA, { rating: 3, answers: [{ question_id: q1, answer: "ok" }, { question_id: q2, answer: "maybe" }] });
  ok("yes/no answer validated", !!r.error && /yes_no/.test(r.error), r.error ?? "");
  r = await submit(slugA, { rating: 3, answers: [{ question_id: q1, answer: "ok" }, { question_id: randomUUID(), answer: "x" }] });
  ok("answers to unknown questions rejected", !!r.error && /unknown_question/.test(r.error), r.error ?? "");
  r = await submit(slugA, { rating: 3, mode: "conversation", conversation: [{ role: "customer", content: "hi" }] });
  ok("conversation mode blocked on free plan", !!r.error && /mode/.test(r.error), r.error ?? "");
  usage = await su(`select reviews_count from public.usage_records where business_id = $1`, [bizA]);
  ok("failed submissions are not counted", usage[0]?.reviews_count === 1, JSON.stringify(usage));

  const sid = randomUUID();
  const payload = JSON.stringify({ submission_id: sid, rating: 4, answers: [{ question_id: q1, answer: "Nice place" }] });
  const s1 = await attempt("service", `select public.submit_review($1, $2::jsonb, 'fp-same') as r`, [slugA, payload]);
  const s2 = await attempt("service", `select public.submit_review($1, $2::jsonb, 'fp-same') as r`, [slugA, payload]);
  ok(
    "retrying the same submission is idempotent",
    !s1.error && !s2.error && (s2.rows[0].r as { duplicate: boolean }).duplicate === true,
    s1.error ?? s2.error ?? "",
  );
  usage = await su(`select reviews_count from public.usage_records where business_id = $1`, [bizA]);
  ok("idempotent retry counted once", usage[0]?.reviews_count === 2);
  r = await submit(slugA, { rating: 4, answers: [{ question_id: q1, answer: "Nice place" }] }, "fp-same");
  ok("same text from same visitor within 24h rejected", !!r.error && /DUPLICATE/.test(r.error), r.error ?? "");
  for (let i = 0; i < 4; i++) await submit(slugA, { rating: 4, answers: [{ question_id: q1, answer: `Visit ${i}` }] }, "fp-spam");
  r = await submit(slugA, { rating: 4, answers: [{ question_id: q1, answer: "Visit 99" }] }, "fp-spam");
  const r6 = await submit(slugA, { rating: 4, answers: [{ question_id: q1, answer: "Visit 100" }] }, "fp-spam");
  ok("more than 5 submissions/hour from one visitor blocked", !r.error && !!r6.error && /RATE_LIMITED/.test(r6.error), (r.error ?? "") + (r6.error ?? ""));

  await attempt(alice, `update public.campaigns set status = 'paused' where id = $1`, [campA]);
  r = await submit(slugA, { rating: 4, answers: [{ question_id: q1, answer: "Paused?" }] });
  ok("paused campaign rejects submissions", !!r.error && /CAMPAIGN_INACTIVE/.test(r.error), r.error ?? "");
  await attempt(alice, `update public.campaigns set status = 'active' where id = $1`, [campA]);

  console.log("\nMonthly allowance (per business, not per campaign)");
  await su(`update public.usage_records set reviews_count = 29 where business_id = $1`, [bizA]);
  r = await submit(slugA, { rating: 5, answers: [{ question_id: q1, answer: "Thirtieth" }] });
  ok("30th review accepted on free plan", !r.error, r.error ?? "");
  r = await submit(slugA, { rating: 5, answers: [{ question_id: q1, answer: "Thirty-first" }] });
  ok("31st review rejected with LIMIT_REACHED", !!r.error && /LIMIT_REACHED/.test(r.error), r.error ?? "");
  usage = await su(`select reviews_count from public.usage_records where business_id = $1`, [bizA]);
  ok("usage never exceeds the limit", usage[0]?.reviews_count === 30);
  const pubFull = (await as("service", `select public.public_campaign($1) as c`, [slugA])).rows[0].c as Record<string, unknown>;
  ok("public page knows the limit is reached", pubFull.limit_reached === true);
  // Old months don't count toward this month.
  await su(`update public.usage_records set period_start = (app.current_period_start() - interval '1 month')::date where business_id = $1`, [bizA]);
  r = await submit(slugA, { rating: 5, answers: [{ question_id: q1, answer: "New month" }] });
  ok("allowance resets in a new month", !r.error, r.error ?? "");

  console.log("\nPlans & feature gates");
  r = await attempt(alice, `insert into public.improvement_plans (business_id, title) values ($1, 'Faster delivery')`, [bizA]);
  ok("free plan cannot create improvement plans (RLS)", !!r.error);
  r = await attempt(alice, `insert into public.testimonials (business_id, review_id, original_text) values ($1, $2, 'x')`, [bizA, firstReview]);
  ok("free plan cannot create testimonials (RLS)", !!r.error);
  await setPlan(bizA, "pro");
  r = await attempt(alice, `insert into public.campaigns (business_id, name) values ($1, 'Second active pro') returning id`, [bizA]);
  ok("pro plan: unlimited active campaigns", !r.error, r.error ?? "");
  r = await attempt(alice, `insert into public.improvement_plans (business_id, title, status) values ($1, 'Faster delivery', 'completed') returning id, completed_at`, [bizA]);
  ok("pro plan can create improvement plans", !r.error && r.rows[0]?.completed_at !== null, r.error ?? "");
  const planA = r.rows[0]?.id as string;
  r = await attempt(alice, `insert into public.improvement_actions (plan_id, business_id, title, is_done) values ($1, $2, 'Call riders', true) returning done_at`, [planA, bizA]);
  ok("actions can be added and done_at is set", !r.error && r.rows[0]?.done_at !== null, r.error ?? "");
  r = await attempt(bob, `insert into public.improvement_actions (plan_id, business_id, title) values ($1, $2, 'x')`, [planA, bizB]);
  ok("cannot add actions to another business's plan", !!r.error);
  r = await attempt(alice, `insert into public.testimonials (business_id, review_id, original_text) values ($1, $2, 'Made up praise!') returning original_text`, [bizA, firstReview]);
  ok("testimonial original text forced to the real customer words", !r.error && String(r.rows[0]?.original_text).includes("jollof"), r.error ?? JSON.stringify(r.rows));
  r = await attempt(alice, `update public.testimonials set original_text = 'Edited' where review_id = $1`, [firstReview]);
  ok("testimonial original text is not editable", !!r.error);
  const res = await su(`select id from public.learning_resources limit 1`);
  r = await attempt(alice, `insert into public.saved_resources (business_id, resource_id) values ($1, $2)`, [bizA, res[0].id]);
  ok("pro plan can save learning resources", !r.error, r.error ?? "");
  r = await attempt(bob, `insert into public.saved_resources (business_id, resource_id) values ($1, $2)`, [bizB, res[0].id]);
  ok("free plan cannot save learning resources", !!r.error);

  // Conversation mode now allowed.
  r = await submit(slugA, { rating: 2, mode: "conversation", conversation: [{ role: "assistant", content: "Tell us more" }, { role: "customer", content: "Delivery was slow" }] });
  ok("pro plan: conversation submission accepted", !r.error, r.error ?? "");
  const convId = (r.rows[0]?.r as { review_id: string })?.review_id;
  const conv = await su(`select r.content, c.messages from public.reviews r join public.review_conversations c on c.review_id = r.id where r.id = $1`, [convId]);
  ok("conversation content contains only customer words", conv[0]?.content === "Delivery was slow");

  // Expired paid plan falls back to free.
  await setPlan(bizA, "pro", "now() - interval '1 day'");
  r = await attempt(alice, `select public.business_entitlements($1) as e`, [bizA]);
  ok("expired paid plan falls back to free", (r.rows[0]?.e as { plan_code: string }).plan_code === "free");
  r = await attempt("service", `select public.public_campaign($1) as c`, [slugA]);
  ok("after downgrade only the oldest active campaign accepts", (r.rows[0]?.c as { accepting: boolean }).accepting === true);
  const newer = await su(`select slug from public.campaigns where business_id = $1 and status = 'active' order by created_at desc limit 1`, [bizA]);
  r = await attempt("service", `select public.public_campaign($1) as c`, [newer[0].slug]);
  ok("newer over-limit campaign stops accepting", (r.rows[0]?.c as { accepting: boolean }).accepting === false);
  await setPlan(bizA, "pro");

  console.log("\nAI output tables are server-written");
  r = await attempt(alice, `insert into public.business_insights (business_id, kind, scope, title, priority, provider, model) values ($1, 'problem', 'trend', 'x', 'high', 'openai', 'm')`, [bizA]);
  ok("users cannot insert insights directly", !!r.error);
  r = await attempt(
    "service",
    `insert into public.business_insights (business_id, kind, scope, title, priority, provider, model, evidence_count) values ($1, 'problem', 'trend', 'Slow delivery', 'high', 'openai', 'm', 3) returning id`,
    [bizA],
  );
  ok("server can insert insights", !r.error, r.error ?? "");
  const insightId = r.rows[0]?.id as string;
  r = await attempt(alice, `update public.business_insights set evidence_count = 99 where id = $1`, [insightId]);
  ok("users cannot alter evidence counts", !!r.error && /permission denied/i.test(r.error));
  r = await attempt(alice, `update public.business_insights set status = 'acknowledged' where id = $1 returning id`, [insightId]);
  ok("users can change insight status", !r.error && r.rows.length === 1, r.error ?? "");
  r = await attempt(bob, `select * from public.business_insights where id = $1`, [insightId]);
  ok("Bob cannot see Alice's insights", r.rows.length === 0);
  r = await attempt(bob, `update public.reviews set internal_note = 'x' where business_id = $1 returning id`, [bizA]);
  ok("Bob cannot update Alice's reviews", r.rows.length === 0);
  r = await attempt(alice, `update public.reviews set rating = 1 where id = $1`, [firstReview]);
  ok("review rating/content cannot be edited by the business", !!r.error && /permission denied/i.test(r.error));

  console.log("\nAnalytics functions");
  r = await attempt(alice, `select public.analytics_overview($1, now() - interval '1 year', now() + interval '1 day') as o`, [bizA]);
  const ov = r.rows[0]?.o as { total: number } | undefined;
  ok("owner can read analytics", !r.error && (ov?.total ?? 0) >= 5, r.error ?? JSON.stringify(ov));
  r = await attempt(bob, `select public.analytics_overview($1, now() - interval '1 year', now())`, [bizA]);
  ok("non-member cannot read analytics", !!r.error);
  r = await attempt(bob, `select * from public.analytics_campaigns($1, now() - interval '1 year', now())`, [bizA]);
  ok("non-member cannot read campaign analytics", !!r.error);
  await su(
    `insert into public.review_ai_analyses (review_id, business_id, provider, model, sentiment, topics, categories)
     values ($1, $2, 'fallback', 'rules', 'negative', '[{"name":"delivery time","sentiment":"negative"}]', '[{"category":"delivery","sentiment":"negative"}]')`,
    [convId, bizA],
  );
  r = await attempt(alice, `select * from public.analytics_topics($1, now() - interval '1 day', now() + interval '1 day', 'negative', 5)`, [bizA]);
  ok("topic aggregation works", r.rows[0]?.topic === "delivery time" && Number(r.rows[0]?.mentions) === 1, r.error ?? JSON.stringify(r.rows));
  r = await attempt(alice, `select * from public.scorecard_counts($1, now() - interval '1 day', now() + interval '1 day')`, [bizA]);
  ok("scorecard counts by category", r.rows[0]?.category === "delivery" && Number(r.rows[0]?.negative) === 1, r.error ?? "");

  console.log("\nVisits");
  await as("service", `select public.record_campaign_visit($1, 'visitor-hash-123456', 'qr')`, [slugA]);
  await as("service", `select public.record_campaign_visit($1, 'visitor-hash-123456', 'qr')`, [slugA]);
  const visits = await su(`select count(*)::int as n from public.campaign_visits where campaign_id = $1`, [campA]);
  ok("visits deduplicated per visitor per day", visits[0]?.n === 1);
  const revCount = await su(`select count(*)::int as n from public.reviews where business_id = $1`, [bizA]);
  const usageNow = await su(`select reviews_count from public.usage_records where business_id = $1 and period_start = app.current_period_start()`, [bizA]);
  ok("visits never count as reviews", (usageNow[0]?.reviews_count as number) <= (revCount[0]?.n as number));

  console.log("\nTeam invitations");
  r = await attempt(alice, `insert into public.business_invitations (business_id, role) values ($1, 'member') returning token`, [bizA]);
  ok("pro plan cannot invite team members", !!r.error);
  await setPlan(bizA, "business");
  r = await attempt(alice, `insert into public.business_invitations (business_id, role) values ($1, 'member') returning token`, [bizA]);
  ok("business plan can create invitations", !r.error, r.error ?? "");
  const token = r.rows[0]?.token as string;
  r = await attempt(carol, `select public.accept_invitation($1)`, [token]);
  ok("invitee can accept", !r.error, r.error ?? "");
  r = await attempt(carol, `select name from public.businesses where id = $1`, [bizA]);
  ok("new member can see the business", r.rows.length === 1);
  r = await attempt(carol, `select public.accept_invitation($1)`, [token]);
  ok("accepting twice is harmless", !r.error);
  r = await attempt(bob, `select public.accept_invitation($1)`, [token]);
  ok("an accepted invitation cannot be reused", !!r.error);
  r = await attempt(carol, `delete from public.campaigns where id = $1 returning id`, [campA]);
  ok("plain members cannot delete campaigns", r.rows.length === 0);
  r = await attempt(carol, `update public.business_members set role = 'owner' where user_id = $1`, [carol]);
  ok("member cannot promote themselves", !!r.error || r.affected === 0);
  r = await attempt(alice, `select * from public.business_entitlements($1)`, [bizA]);
  void campB;

  console.log("\nReview sharing");
  const freeHasSharing = await su(`select 1 from public.subscription_plans where code = 'free' and 'review_sharing' = any (features)`);
  ok("review sharing is on the Free plan", freeHasSharing.length === 1);
  r = await submit(slugA, { customer_name: "Ada Obi", rating: 5, answers: [{ question_id: q1, answer: "The suya was perfectly spiced and the staff were kind" }] });
  const shareRev = (r.rows[0]?.r as { review_id: string })?.review_id;
  ok("review for sharing submitted", !!shareRev, r.error ?? "");
  r = await attempt(alice, `update public.reviews set share_consent = true where id = $1`, [shareRev]);
  ok("business cannot fake customer consent", !!r.error);
  r = await attempt(alice, `insert into public.review_shares (business_id, review_id, quote) values ($1, $2, 'perfectly spiced')`, [bizA, shareRev]);
  ok("cannot share without customer consent", !!r.error && /did not agree/.test(r.error), r.error ?? "");
  await as("service", `update public.reviews set share_consent = true, share_consent_at = now() where id = $1`, [shareRev]);
  r = await attempt(alice, `insert into public.review_shares (business_id, review_id, quote) values ($1, $2, 'Best restaurant in Lagos!')`, [bizA, shareRev]);
  ok("invented quote rejected", !!r.error && /exact words/.test(r.error), r.error ?? "");
  r = await attempt(carol, `insert into public.review_shares (business_id, review_id, quote) values ($1, $2, 'perfectly spiced')`, [bizA, shareRev]);
  ok("plain member cannot publish a share", !!r.error);
  r = await attempt(bob, `insert into public.review_shares (business_id, review_id, quote) values ($1, $2, 'perfectly spiced')`, [bizB, shareRev]);
  ok("another business cannot share this review", !!r.error);
  r = await attempt(alice, `insert into public.review_shares (business_id, review_id, quote, display_name, rating) values ($1, $2, 'perfectly spiced', 'Fake Name', 5)`, [bizA, shareRev]);
  ok("display name and rating cannot be supplied", !!r.error);
  r = await attempt(alice, `insert into public.review_shares (business_id, review_id, quote) values ($1, $2, '  The SUYA was   perfectly spiced ') returning token, display_name, rating, quote`, [bizA, shareRev]);
  ok("verbatim excerpt can be shared (case/spacing tolerant)", !r.error && r.rows[0]?.display_name === "Ada" && r.rows[0]?.rating === 5, r.error ?? JSON.stringify(r.rows[0]));
  const shareToken = r.rows[0]?.token as string;
  r = await attempt(bob, `select * from public.review_shares where business_id = $1`, [bizA]);
  ok("other tenants cannot see shares", r.rows.length === 0);
  r = await attempt(null, `select public.public_review_share($1)`, [shareToken]);
  ok("anon cannot call public_review_share directly", !!r.error);
  r = await attempt(alice, `select public.public_review_share($1)`, [shareToken]);
  ok("users cannot call public_review_share directly", !!r.error);
  r = await attempt("service", `select public.public_review_share($1) as s`, [shareToken]);
  const sharePub = r.rows[0]?.s as Record<string, unknown> | null;
  ok("public card has the quote and first name only", sharePub?.display_name === "Ada" && String(sharePub?.quote).includes("perfectly spiced") && !("business_id" in (sharePub ?? {})) && !("review_id" in (sharePub ?? {})), JSON.stringify(sharePub));
  r = await attempt(alice, `update public.review_shares set attribution = 'anonymous' where token = $1 returning display_name`, [shareToken]);
  ok("switching to anonymous hides the name", !r.error && r.rows[0]?.display_name === null, r.error ?? "");
  r = await attempt(alice, `update public.review_shares set quote = 'Amazing, 10/10' where token = $1`, [shareToken]);
  ok("editing to an invented quote is rejected", !!r.error);
  r = await attempt(carol, `update public.review_shares set revoked_at = now() where token = $1`, [shareToken]);
  ok("plain member cannot revoke", !!r.error || r.affected === 0);
  r = await attempt(alice, `update public.review_shares set revoked_at = now() where token = $1`, [shareToken]);
  ok("owner can revoke", !r.error && r.affected === 1, r.error ?? "");
  r = await attempt("service", `select public.public_review_share($1) as s`, [shareToken]);
  ok("revoked share is no longer public", !r.error && r.rows[0]?.s === null);

  console.log("\nGrowth features (migration 8)");
  // Google review link: shown to everyone, never gated on rating.
  r = await attempt(alice, `update public.businesses set google_review_url = 'http://evil.example' where id = $1`, [bizA]);
  ok("Google link must be https", !!r.error);
  r = await attempt(carol, `update public.businesses set google_review_url = 'https://g.page/r/abc/review' where id = $1`, [bizA]);
  ok("plain member cannot set the Google link", !!r.error || r.affected === 0);
  r = await attempt(alice, `update public.businesses set google_review_url = 'https://g.page/r/abc/review' where id = $1`, [bizA]);
  ok("owner can set the Google link", !r.error && r.affected === 1, r.error ?? "");
  r = await attempt("service", `select public.public_campaign($1) as c`, [slugA]);
  const pc = r.rows[0]?.c as Record<string, unknown>;
  ok("public campaign exposes the Google link (no rating condition)", pc?.google_review_url === "https://g.page/r/abc/review" && "voice_enabled" in pc, JSON.stringify(pc));
  r = await attempt(alice, `select public.public_campaign($1)`, [slugA]);
  ok("users still cannot call public_campaign directly", !!r.error);
  ok("voice reviews on for a Business plan", pc?.voice_enabled === true, JSON.stringify(pc?.voice_enabled));
  await setPlan(bizA, "free", null);
  r = await attempt("service", `select public.public_campaign($1) as c`, [slugA]);
  const pcFree = r.rows[0]?.c as Record<string, unknown>;
  ok("voice reviews off on the free plan", pcFree?.voice_enabled === false, JSON.stringify(pcFree?.voice_enabled));
  ok("Google link still shown on the free plan", pcFree?.google_review_url === "https://g.page/r/abc/review");
  await setPlan(bizA, "business");

  // Needs-attention flag
  r = await submit(slugA, { rating: 1, answers: [{ question_id: q1, answer: "Cold food and Tunde was rude to us" }] });
  const badRev = (r.rows[0]?.r as { review_id: string })?.review_id;
  let att = await su(`select attention_status, attention_reason from public.reviews where id = $1`, [badRev]);
  ok("1-star review is flagged for attention", att[0]?.attention_status === "open" && att[0]?.attention_reason === "low_rating", JSON.stringify(att[0]));
  r = await submit(slugA, { rating: 5, answers: [{ question_id: q1, answer: "Lovely evening" }] });
  const goodRev = (r.rows[0]?.r as { review_id: string })?.review_id;
  att = await su(`select attention_status from public.reviews where id = $1`, [goodRev]);
  ok("5-star review is not flagged", att[0]?.attention_status === null);
  await as("service", `update public.reviews set sentiment = 'negative' where id = $1`, [goodRev]);
  att = await su(`select attention_status, attention_reason from public.reviews where id = $1`, [goodRev]);
  ok("negative analysis flags a review", att[0]?.attention_status === "open" && att[0]?.attention_reason === "negative_feedback");
  r = await attempt(bob, `update public.reviews set attention_status = 'resolved' where id = $1`, [badRev]);
  ok("another business cannot resolve the complaint", !!r.error || r.affected === 0);
  r = await attempt(carol, `update public.reviews set attention_status = 'resolved', resolution_note = 'Called and refunded' where id = $1 returning resolved_at, resolved_by`, [badRev]);
  ok("team member can resolve with a note (who/when recorded)", !r.error && !!r.rows[0]?.resolved_at && r.rows[0]?.resolved_by === carol, r.error ?? "");
  await as("service", `update public.reviews set sentiment = 'negative' where id = $1`, [badRev]);
  att = await su(`select attention_status from public.reviews where id = $1`, [badRev]);
  ok("re-analysis never re-opens a resolved complaint", att[0]?.attention_status === "resolved");
  r = await attempt(alice, `update public.reviews set language = 'yo' where id = $1`, [badRev]);
  ok("language is server-only", !!r.error);

  // Contact details the customer chose to share
  await as("service", `insert into public.review_contacts (review_id, business_id, phone, consent_text) values ($1, $2, '+2348012345678', 'You may contact me')`, [badRev, bizA]);
  r = await attempt(alice, `select phone from public.review_contacts where review_id = $1`, [badRev]);
  ok("owner can see consented contact", r.rows[0]?.phone === "+2348012345678");
  r = await attempt(carol, `select phone from public.review_contacts where review_id = $1`, [badRev]);
  ok("plain member cannot see contact details", r.rows.length === 0);
  r = await attempt(bob, `select phone from public.review_contacts where review_id = $1`, [badRev]);
  ok("other business cannot see contact details", r.rows.length === 0);
  r = await attempt(alice, `insert into public.review_contacts (review_id, business_id, phone, consent_text) values ($1, $2, '+2348000000000', 'x')`, [goodRev, bizA]);
  ok("business cannot invent contact consent", !!r.error);
  r = await attempt(null, `select * from public.review_contacts`);
  ok("anon cannot read contacts", !!r.error || r.rows.length === 0);

  // Push subscriptions
  await as("service", `insert into public.push_subscriptions (user_id, business_id, endpoint, p256dh, auth) values ($1, $2, 'https://push.example/alice', 'k', 'a')`, [alice, bizA]);
  r = await attempt(alice, `select endpoint, p256dh from public.push_subscriptions`);
  ok("user sees own push subscription", r.rows.length === 1);
  r = await attempt(carol, `select * from public.push_subscriptions`);
  ok("others cannot see a user's push subscription", r.rows.length === 0);
  r = await attempt(carol, `delete from public.push_subscriptions where user_id = $1`, [alice]);
  ok("others cannot delete it", r.affected === 0);
  r = await attempt(alice, `insert into public.push_subscriptions (user_id, business_id, endpoint, p256dh, auth) values ($1, $2, 'https://push.example/x', 'k', 'a')`, [alice, bizB]);
  ok("users cannot insert subscriptions directly", !!r.error);
  r = await attempt(alice, `update public.push_subscriptions set notify_negative = false where user_id = $1`, [alice]);
  ok("user can change own preference", !r.error && r.affected === 1, r.error ?? "");

  // Staff mentions (Business plan)
  r = await attempt(alice, `insert into public.staff_members (business_id, name) values ($1, 'Tunde') returning id`, [bizA]);
  const tunde = r.rows[0]?.id as string;
  ok("owner on Business can add a staff name", !r.error && !!tunde, r.error ?? "");
  r = await attempt(bob, `insert into public.staff_members (business_id, name) values ($1, 'Ngozi')`, [bizB]);
  ok("staff mentions need the Business plan", !!r.error);
  r = await attempt("service", `insert into public.review_staff_mentions (business_id, review_id, staff_member_id, name_mentioned, sentiment, source) values ($1, $2, $3, 'Kemi', 'negative', 'ai')`, [bizA, badRev, tunde]);
  ok("a name the customer never wrote is rejected", !!r.error && /does not appear/.test(r.error), r.error ?? "");
  r = await attempt("service", `insert into public.review_staff_mentions (business_id, review_id, staff_member_id, name_mentioned, sentiment, quote, source) values ($1, $2, $3, 'Tunde', 'negative', 'Invented words', 'ai') returning quote`, [bizA, badRev, tunde]);
  ok("real mention stored; invented quote dropped", !r.error && r.rows[0]?.quote === null, r.error ?? "");
  r = await attempt(alice, `insert into public.review_staff_mentions (business_id, review_id, name_mentioned, sentiment, source) values ($1, $2, 'Tunde', 'positive', 'match')`, [bizA, goodRev]);
  ok("businesses cannot write mentions directly", !!r.error);
  r = await attempt(bob, `select * from public.review_staff_mentions`);
  ok("other tenants cannot see mentions", r.rows.length === 0);

  // Website widget: consented, active shares only
  const wt = (await su(`select widget_token from public.businesses where id = $1`, [bizA]))[0].widget_token as string;
  r = await attempt("service", `select public.public_widget($1) as w`, [wt]);
  ok("widget is off until enabled", r.rows[0]?.w === null);
  await attempt(alice, `update public.businesses set widget_enabled = true where id = $1`, [bizA]);
  r = await attempt("service", `select public.public_widget($1) as w`, [wt]);
  const w = r.rows[0]?.w as { reviews: unknown[]; business_name: string };
  ok("widget shows no revoked shares", !!w && w.reviews.length === 0, JSON.stringify(w));
  await attempt(alice, `update public.review_shares set revoked_at = null where token = $1`, [shareToken]);
  r = await attempt("service", `select public.public_widget($1) as w`, [wt]);
  ok("widget shows an active, consented share", (r.rows[0]?.w as typeof w).reviews.length === 1);
  r = await attempt(null, `select public.public_widget($1)`, [wt]);
  ok("anon cannot call public_widget directly", !!r.error);

  // Onboarding
  r = await attempt(bob, `select public.mark_onboarding_step($1, 'link_copied')`, [bizA]);
  ok("cannot mark another business's checklist", !!r.error);
  r = await attempt(alice, `select public.mark_onboarding_step($1, 'link_copied')`, [bizA]);
  const onb = await su(`select onboarding from public.businesses where id = $1`, [bizA]);
  ok("owner records a real onboarding step", !r.error && !!(onb[0]?.onboarding as Record<string, string>)?.link_copied, r.error ?? "");

  // Annual pricing
  const plans = await su(`select code, price_kobo, annual_price_kobo from public.subscription_plans where price_kobo > 0`);
  ok("annual price is 10x monthly for paid plans", plans.length > 0 && plans.every((p) => Number(p.annual_price_kobo) === Number(p.price_kobo) * 10));

  // Referrals
  const dan = await createUser("dan@test.local", "Dan");
  const bizD = await createBusiness(dan, "Dan Salon");
  const codeA = (await su(`select referral_code from public.businesses where id = $1`, [bizA]))[0].referral_code as string;
  r = await attempt(alice, `select public.record_referral($1, $2)`, [codeA, bizD]);
  ok("users cannot record referrals directly", !!r.error);
  r = await attempt("service", `select public.record_referral($1, $2) as s`, [codeA, bizA]);
  ok("a business cannot refer itself", r.rows[0]?.s === "rejected");
  r = await attempt("service", `select public.record_referral('NOSUCHCODE', $1) as s`, [bizD]);
  ok("unknown referral code is ignored", r.rows[0]?.s === "invalid", r.error ?? JSON.stringify(r.rows[0]));
  // A team member of the referrer who opens their own business cannot earn the referrer a reward.
  const erin = await createUser("erin@test.local", "Erin");
  const bizE = await createBusiness(erin, "Erin Prints");
  await su(`insert into public.business_members (business_id, user_id, role) values ($1, $2, 'member')`, [bizA, erin]);
  r = await attempt("service", `select public.record_referral($1, $2) as s`, [codeA, bizE]);
  const selfRef = await su(`select status, reject_reason from public.referrals where referred_business_id = $1`, [bizE]);
  ok("referral by the referrer's own team member is recorded as rejected", r.rows[0]?.s === "rejected" && selfRef[0]?.reject_reason === "self_referral", r.error ?? JSON.stringify(selfRef[0]));
  await su(`delete from public.business_members where business_id = $1 and user_id = $2`, [bizA, erin]);
  r = await attempt("service", `select public.record_referral($1, $2) as s`, [codeA.toLowerCase(), bizD]);
  ok("referral recorded as pending", r.rows[0]?.s === "pending", r.error ?? JSON.stringify(r.rows[0]));
  r = await attempt("service", `select public.record_referral($1, $2) as s`, [codeA, bizD]);
  ok("a business can only be referred once", r.rows[0]?.s === "exists");
  const refId = (await su(`select id from public.referrals where referred_business_id = $1`, [bizD]))[0].id as string;
  r = await attempt("service", `select public.apply_referral_reward($1)`, [refId]);
  ok("pending referral cannot be rewarded", !!r.error);
  await su(`insert into public.payment_transactions (business_id, provider, reference, amount_kobo, status) values ($1, 'demo', 'demo-ref-1', 500000, 'success')`, [bizD]);
  r = await attempt("service", `select public.qualify_referral($1, 'demo-ref-1') as q`, [bizD]);
  ok("demo payment does not qualify a referral", r.rows[0]?.q === false);
  await su(`insert into public.payment_transactions (business_id, provider, reference, amount_kobo, status) values ($1, 'paystack', 'ps-ref-1', 500000, 'success')`, [bizD]);
  r = await attempt("service", `select public.qualify_referral($1, 'ps-ref-1') as q`, [bizD]);
  ok("verified real payment qualifies the referral", r.rows[0]?.q === true);
  await setPlan(bizA, "pro", "now() + interval '10 days'");
  r = await attempt("service", `select public.apply_referral_reward($1) as x`, [refId]);
  const endA = await su(`select current_period_end > now() + interval '35 days' as extended from public.subscriptions where business_id = $1`, [bizA]);
  ok("reward extends the referrer's paid period by a month", !r.error && endA[0]?.extended === true, r.error ?? "");
  r = await attempt("service", `select public.apply_referral_reward($1)`, [refId]);
  ok("a referral is rewarded only once", !!r.error);
  r = await attempt(alice, `select status from public.referrals where referrer_business_id = $1`, [bizA]);
  ok("referrer sees their referral history", r.rows.some((x) => x.status === "rewarded"));
  r = await attempt(dan, `select * from public.referrals`);
  ok("referred business cannot see the referrer's history", r.rows.length === 0);

  // Platform admin functions
  r = await attempt(alice, `select public.platform_metrics()`);
  ok("users cannot call platform_metrics", !!r.error);
  r = await attempt(null, `select * from public.platform_businesses()`);
  ok("anon cannot call platform_businesses", !!r.error);
  r = await attempt("service", `select public.platform_metrics() as m`);
  const m = r.rows[0]?.m as Record<string, number>;
  ok("revenue counts only real verified payments", !r.error && Number(m.revenue_kobo) === 500000 && Number(m.demo_payments) >= 1, r.error ?? JSON.stringify(m));
  r = await attempt("service", `select name, owner_email from public.platform_businesses('salon')`);
  ok("admin business search works", r.rows.length === 1 && r.rows[0].owner_email === "dan@test.local", r.error ?? "");

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) {
    console.log("\nFailures:\n - " + failures.join("\n - "));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
