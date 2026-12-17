// Browser walkthrough: drives the real app in headless Chrome/Edge and saves
// screenshots of every new screen.
//
//   npm run build && npm run test:ui
//
// - Starts `next start` (the production build) on port 3299
// - Creates a throwaway confirmed user + "Amala Corner" business on the
//   Business plan, with sample reviews submitted through the real public API
//   (so triggers, staff matching and background analysis all run). A second
//   throwaway business is referred by the first. Everything is deleted at the end.
// - The local server's admin allowlist gets the throwaway email added for this
//   run only (.env.local is not changed).
// - Fills in and submits the public review page like a customer, logs in
//   through the real login form, and visits every screen on a phone-sized and a
//   desktop-sized window
// - Fails on any console error or uncaught exception
// - Saves screenshots to ./ui-screenshots (git-ignored)
//
// Uses the Chrome DevTools Protocol over Node's built-in WebSocket: no extra
// packages. Set CHROME_PATH if Chrome/Edge isn't in the default location.

import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!;
const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY)!;
const PORT = 3299;
const APP = `http://localhost:${PORT}`;
const OUT = "ui-screenshots";
const CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean) as string[];
const chromePath = CANDIDATES.find((p) => existsSync(p));
if (!chromePath || !url || !anonKey || !serviceKey) {
  console.error("Need Chrome/Edge (CHROME_PATH) and the Supabase keys in .env.local");
  process.exit(1);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
const problems: string[] = [];
const steps: string[] = [];
const procs: ChildProcess[] = [];
const users: string[] = [];
const businesses: string[] = [];

// ------------------------------------------------------------------ CDP
class Page {
  private id = 0;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private ws: WebSocket;
  constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id)!;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message));
        else p.resolve(msg.result);
      } else if (msg.method === "Runtime.exceptionThrown") {
        problems.push(`Uncaught: ${msg.params.exceptionDetails?.exception?.description ?? msg.params.exceptionDetails?.text}`);
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
        problems.push(`console.error: ${msg.params.args.map((a: { value?: unknown; description?: string }) => a.value ?? a.description).join(" ")}`);
      } else if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") {
        const e = msg.params.entry;
        if (!/favicon|chrome-extension/.test(e.url ?? "")) problems.push(`log: ${e.text} ${e.url ?? ""}`);
      }
    });
  }
  send<T = unknown>(method: string, params: object = {}): Promise<T> {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise<T>((resolve, reject) => this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject }));
  }
  async eval<T = unknown>(expression: string): Promise<T> {
    const r = await this.send<{ result: { value: T }; exceptionDetails?: { text: string } }>("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`eval failed: ${r.exceptionDetails.text} in ${expression.slice(0, 80)}`);
    return r.result.value;
  }
  async waitFor(expression: string, label: string, timeout = 20000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await this.eval<boolean>(`!!(${expression})`).catch(() => false)) return;
      await sleep(150);
    }
    throw new Error(`Timed out waiting for: ${label}`);
  }
  async goto(path: string) {
    await this.send("Page.navigate", { url: APP + path });
    await sleep(300);
    await this.waitFor(`document.readyState === 'complete'`, "page load", 60000);
    await sleep(400);
  }
  /** Viewport screenshot, optionally after scrolling an element near the top. */
  async screenshot(name: string, scrollTo?: string, offset = 72) {
    if (scrollTo) {
      await this.waitFor(scrollTo, `element for ${name}`);
      await this.eval(`(() => { const el = ${scrollTo}; window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - ${offset}); })()`);
    } else {
      await this.eval(`window.scrollTo(0, 0)`);
    }
    await sleep(450);
    const { data } = await this.send<{ data: string }>("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(OUT, `${name}.png`), Buffer.from(data, "base64"));
  }
  async viewport(width: number, height: number, mobile: boolean) {
    await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  }
  /** The signed-in session cookies, for fetching the PDF routes as this user. */
  async cookieHeader() {
    const { cookies } = await this.send<{ cookies: { name: string; value: string }[] }>("Network.getCookies", { urls: [APP] });
    return cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  }
  click = (expression: string) => this.eval(`(${expression}).click()`);
  /** Set a React-controlled input's value like a user typing. */
  type = (selector: string, value: string) =>
    this.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
}

const byText = (tag: string, text: string) => `[...document.querySelectorAll(${JSON.stringify(tag)})].find(e => e.innerText.trim().includes(${JSON.stringify(text)}))`;
const heading = (text: string) => byText("h1,h2,h3,[data-slot=card-title]", text);

// ------------------------------------------------------------------ data
const SAMPLE: { name: string; rating: number; liked?: string; better?: string; lang?: string; phone?: string; share?: boolean }[] = [
  { name: "Chiamaka Obi", rating: 5, liked: "The jollof rice was smoky and delicious. Tunde at the counter was so friendly and quick.", share: true },
  { name: "Ibrahim Musa", rating: 5, liked: "Fast service and the amala was soft and fresh. Amaka served us with a big smile.", share: true },
  { name: "Funke Adeyemi", rating: 4, liked: "Lovely ewedu and gbegiri, generous portions.", better: "The queue at lunch time was a bit long." },
  { name: "Emeka Nwosu", rating: 2, liked: "", better: "We waited 45 minutes for our food and it came cold. Nobody told us about the delay.", phone: "08031234567" },
  { name: "Grace Bassey", rating: 5, liked: "Clean place, good music and Tunde remembered my order from last week!", share: true },
  { name: "Yusuf Bello", rating: 3, liked: "Food was tasty.", better: "Parking is difficult and the AC was not working." },
  { name: "Aisha Lawal", rating: 1, better: "I was charged twice on my card and the manager was not around to fix it.", phone: "08127654321" },
  { name: "Tolu Ogunleye", rating: 5, liked: "Ounjẹ naa dun gan-an, iṣẹ wọn si yara.", lang: "yo" },
  { name: "Ngozi Eze", rating: 4, liked: "The pepper soup na correct one, Amaka sabi her work well well.", lang: "pcm" },
  { name: "Kunle Bakare", rating: 5, liked: "Best amala in the area. Staff are polite and the place is always clean." },
];

async function submitReview(slug: string, qLiked: string, qBetter: string, r: (typeof SAMPLE)[number], i: number) {
  const answers = [
    ...(r.liked ? [{ question_id: qLiked, answer: r.liked }] : []),
    ...(r.better ? [{ question_id: qBetter, answer: r.better }] : []),
  ];
  const body = {
    submission_id: randomUUID(),
    mode: "form",
    customer_name: r.name,
    rating: r.rating,
    answers,
    share_consent: !!r.share,
    source: i % 2 ? "qr" : "link",
    language: r.lang ?? "en",
    ...(r.phone ? { contact: { phone: r.phone, consent: true } } : {}),
  };
  // Each sample "customer" gets its own address so the per-visitor limits apply as they would to real people.
  const res = await fetch(`${APP}/api/public/r/${slug}/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": `10.99.0.${i + 10}`, "User-Agent": `walkthrough-customer-${i}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`sample review ${i} failed: ${res.status} ${await res.text()}`);
}

async function createAccount(email: string, password: string, fullName: string, bizName: string, industry: string) {
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
  if (created.error) throw created.error;
  users.push(created.data.user.id);
  const client = createClient(url, anonKey, { auth: { persistSession: false } });
  const s = await client.auth.signInWithPassword({ email, password });
  if (s.error) throw s.error;
  const biz = await client.rpc("create_business", { p_name: bizName, p_business_type: "business", p_industry: industry } as never);
  if (biz.error) throw biz.error;
  businesses.push(biz.data as string);
  return { client, userId: created.data.user.id, businessId: biz.data as string };
}

async function seed(email: string, password: string) {
  const { client, businessId } = await createAccount(email, password, "Adaeze Okafor", "Amala Corner", "Restaurant");
  // Business plan for this throwaway business only, so every feature is visible.
  const plan = await admin.from("subscription_plans").select("id").eq("code", "business").single();
  await admin
    .from("subscriptions")
    .update({ plan_id: plan.data!.id, status: "active", current_period_start: new Date().toISOString(), current_period_end: new Date(Date.now() + 30 * 864e5).toISOString() })
    .eq("business_id", businessId);
  await client.from("businesses").update({ google_review_url: "https://g.page/r/amala-corner-example/review" }).eq("id", businessId);
  await admin.from("staff_members").insert([
    { business_id: businessId, name: "Tunde" },
    { business_id: businessId, name: "Amaka" },
  ]);

  const camp = await client.from("campaigns").insert({ business_id: businessId, name: "Dine-in feedback", purpose: "general", ask_rating: true }).select("id, slug").single();
  if (camp.error) throw camp.error;
  const prompts = [
    { prompt: "What did you like most about our service?", kind: "long_text" },
    { prompt: "Was there anything we could have done better?", kind: "long_text" },
  ];
  const qs = await client
    .from("campaign_questions")
    .insert(prompts.map((p, i) => ({ campaign_id: camp.data.id, business_id: businessId, prompt: p.prompt, kind: p.kind, position: i })))
    .select("id, position");
  if (qs.error) throw qs.error;
  const qLiked = qs.data.find((q) => q.position === 0)!.id;
  const qBetter = qs.data.find((q) => q.position === 1)!.id;

  for (const [i, r] of SAMPLE.entries()) await submitReview(camp.data.slug, qLiked, qBetter, r, i);

  // Wait for the background analysis of every review.
  for (let i = 0; i < 40; i++) {
    const { data } = await admin.from("reviews").select("analysis_status").eq("business_id", businessId);
    if (data && data.length === SAMPLE.length && data.every((x) => x.analysis_status === "done")) break;
    await sleep(1000);
  }

  // Share two consented reviews (exact quotes), so the widget and share cards have content.
  const { data: revs } = await client.from("reviews").select("id, customer_name, content, rating, share_consent").eq("business_id", businessId);
  const byName = (n: string) => revs!.find((r) => r.customer_name === n)!;
  for (const [n, quote] of [
    ["Chiamaka Obi", "The jollof rice was smoky and delicious."],
    ["Grace Bassey", "Clean place, good music and Tunde remembered my order from last week!"],
  ] as const) {
    const s = await client.from("review_shares").insert({ business_id: businessId, review_id: byName(n).id, quote }).select("token").single();
    if (s.error) throw s.error;
  }
  // One complaint already handled, one still open.
  await client.from("reviews").update({ attention_status: "resolved", resolution_note: "Called Yusuf, apologised and fixed the AC the same day." }).eq("id", byName("Yusuf Bello").id);
  await client.from("businesses").update({ widget_enabled: true }).eq("id", businessId);
  await client.rpc("mark_onboarding_step", { p_business: businessId, p_step: "link_copied" } as never);

  // A second business referred by the first (pending until it pays).
  const code = (await admin.from("businesses").select("referral_code").eq("id", businessId).single()).data!.referral_code as string;
  const stamp = Date.now().toString(36);
  const other = await createAccount(`walkthrough-ref-${stamp}@example.com`, randomUUID(), "Bisi Salami", "Bisi's Beauty Studio", "Salon");
  await admin.rpc("record_referral", { p_code: code, p_referred: other.businessId } as never);

  const complaint = byName("Emeka Nwosu").id;
  const shared = byName("Chiamaka Obi").id;
  const widgetToken = (await admin.from("businesses").select("widget_token").eq("id", businessId).single()).data!.widget_token as string;
  const shareToken = (await admin.from("review_shares").select("token").eq("review_id", shared).single()).data!.token as string;
  return { slug: camp.data.slug as string, campaignId: camp.data.id as string, businessId, complaint, shared, widgetToken, shareToken };
}

/** Removes throwaway accounts (and their businesses) left by any earlier run that crashed. */
async function sweepLeftovers() {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const stale = (data?.users ?? []).filter((u) => /^walkthrough(-ref)?-[a-z0-9]+@example\.com$/.test(u.email ?? "") && !users.includes(u.id));
  for (const u of stale) {
    const { data: owned } = await admin.from("businesses").select("id").eq("owner_id", u.id);
    for (const b of owned ?? []) await admin.from("businesses").delete().eq("id", b.id);
    await admin.auth.admin.deleteUser(u.id);
  }
  return stale.length;
}

function killTree(p: ChildProcess) {
  if (!p.pid) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"], { stdio: "ignore" });
  else p.kill("SIGTERM");
}

// ------------------------------------------------------------------ main
async function main() {
  const swept = await sweepLeftovers();
  if (swept) console.log(`removed ${swept} throwaway account(s) left by an earlier run`);
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const stamp = Date.now().toString(36);
  const email = `walkthrough-${stamp}@example.com`;
  const password = `Ui-pass-${stamp}-7`;

  // 1. Serve the production build. The throwaway email is added to the admin list for this process only.
  const adminList = [process.env.PLATFORM_ADMIN_EMAILS, email].filter(Boolean).join(",");
  const server = spawn("npx", ["next", "start", "-p", String(PORT)], { shell: true, stdio: "ignore", env: { ...process.env, PLATFORM_ADMIN_EMAILS: adminList } });
  procs.push(server);
  for (let i = 0; i < 60; i++) {
    if (await fetch(APP).then((r) => r.ok).catch(() => false)) break;
    await sleep(500);
  }

  // 2. Test account + sample data.
  const d = await seed(email, password);
  steps.push(`PASS  seeded ${SAMPLE.length} reviews through the public API`);

  // 3. Headless browser.
  const profileDir = mkdtempSync(join(tmpdir(), "reviewsty-ui-"));
  const chrome = spawn(chromePath!, ["--headless=new", "--remote-debugging-port=9334", `--user-data-dir=${profileDir}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--hide-scrollbars", "about:blank"]);
  procs.push(chrome);
  let wsUrl = "";
  for (let i = 0; i < 60 && !wsUrl; i++) {
    const targets = await fetch("http://127.0.0.1:9334/json").then((r) => r.json() as Promise<{ type: string; webSocketDebuggerUrl: string }[]>).catch(() => []);
    wsUrl = targets.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? "";
    if (!wsUrl) await sleep(300);
  }
  if (!wsUrl) throw new Error("Could not connect to the headless browser");
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  const page = new Page(ws);
  await page.send("Runtime.enable");
  await page.send("Log.enable");
  await page.send("Page.enable");
  await page.send("Network.enable");
  await page.viewport(390, 844, true);

  const step = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      steps.push(`PASS  ${name}`);
    } catch (err) {
      steps.push(`FAIL  ${name}: ${err instanceof Error ? err.message : err}`);
    }
  };

  // ---- Public review page (as a customer, signed out)
  await step("public page in English", async () => {
    await page.goto(`/r/${d.slug}`);
    await page.waitFor(byText("button", "Submit feedback"), "submit button");
    await page.screenshot("01-public-en-mobile");
  });
  await step("public page in Yorùbá", async () => {
    await page.goto(`/r/${d.slug}?lang=yo`);
    await page.waitFor(`document.querySelector('[lang=yo]')`, "lang=yo");
    await page.screenshot("02-public-yoruba-mobile");
  });
  await step("public page in Pidgin", async () => {
    await page.goto(`/r/${d.slug}?lang=pcm`);
    await page.screenshot("02b-public-pidgin-mobile");
  });
  await step("low-data mode", async () => {
    await page.goto(`/r/${d.slug}?lite=1`);
    await page.screenshot("03-public-lite-mobile");
  });
  await step("customer leaves a 2-star review with a callback number", async () => {
    await page.goto(`/r/${d.slug}`);
    await page.click(`document.querySelector('[role=radiogroup] button:nth-child(2)')`);
    await page.type("textarea", "The rice was good but we waited too long for drinks.");
    await page.type("#customer_name", "Femi");
    await page.click(byText("label", "contact"));
    await page.waitFor(`document.querySelector('#contact_phone')`, "phone field");
    await page.type("#contact_phone", "08025550199");
    await page.screenshot("04-public-contact-consent-mobile", byText("label", "contact"), 260);
    await page.click(byText("button", "Submit feedback"));
    await page.waitFor(byText("a", "Write a Google review"), "Google review button after submitting");
    await page.screenshot("05-public-thanks-google-mobile");
  });

  // ---- Owner: log in through the real form
  await step("owner logs in", async () => {
    await page.goto("/login");
    await page.type("#email", email);
    await page.type("#password", password);
    await page.click(`document.querySelector('form button[type=submit]')`);
    await page.waitFor(`location.pathname.startsWith('/dashboard')`, "dashboard after login");
  });

  const visit = async (name: string, path: string, ready: string, scrollTo?: string, offset?: number) =>
    step(name, async () => {
      await page.goto(path);
      await page.waitFor(ready, `content of ${path}`);
      // Nothing may push the page wider than the screen (a sideways-scrolling phone page is a bug).
      const overflow = await page.eval<number>(`document.documentElement.scrollWidth - window.innerWidth`);
      await page.screenshot(name, scrollTo, offset);
      if (overflow > 1) throw new Error(`page is ${overflow}px wider than the screen`);
    });

  await visit("06-dashboard-mobile", "/dashboard", heading("attention"));
  await visit("06b-dashboard-attention-mobile", "/dashboard", heading("attention"), heading("attention"));
  await visit("07-reviews-needs-attention-mobile", "/reviews?attention=open", byText("a,div", "Emeka"));
  await visit("08-complaint-followup-mobile", `/reviews/${d.complaint}`, byText("a", "WhatsApp"), heading("Needs attention"));
  await visit("09-promote-qr-mobile", "/promote", heading("Get more reviews"));
  await visit("10-promote-templates-mobile", "/promote", heading("Message templates"), heading("Message templates"));
  await visit("11-monthly-report-mobile", "/reports", heading("Monthly report"));
  await visit("12-settings-google-mobile", "/settings/google", `document.querySelector('input[value*="g.page"]')`);
  await visit("13-settings-alerts-mobile", "/settings/alerts", heading("Alerts for feedback"));
  await visit("14-settings-widget-mobile", "/settings/widget", heading("Show reviews on your website"));
  await visit("15-settings-staff-mobile", "/settings/staff", byText("li,div,td", "Tunde"));
  await visit("16-analytics-staff-mobile", "/analytics/staff", byText("div,td,li", "Amaka"));
  await visit("17-settings-referrals-mobile", "/settings/referrals", byText("li", "A business joined"));
  await visit("18-billing-yearly-mobile", "/billing?interval=yearly", byText("a,button", "Yearly"));
  await visit("18b-billing-yearly-plans-mobile", "/billing?interval=yearly", byText("a,button", "Yearly"), `[...document.querySelectorAll("a")].find(e => e.innerText.trim() === "Monthly")`, 24);
  await visit("19-share-designs-mobile", `/reviews/${d.shared}`, byText("button,a", "Bold"), heading("Share"));

  await step("share card images in 3 designs", async () => {
    for (const [style, format] of [["classic", "square"], ["bold", "square"], ["minimal", "story"], ["bold", "wide"]]) {
      const res = await fetch(`${APP}/s/${d.shareToken}/image?style=${style}&format=${format}`);
      if (!res.ok || res.headers.get("content-type") !== "image/png") throw new Error(`${style}/${format}: ${res.status}`);
      writeFileSync(join(OUT, `20-share-card-${style}-${format}.png`), Buffer.from(await res.arrayBuffer()));
    }
  });

  await step("monthly report PDF downloads", async () => {
    const cookie = await page.cookieHeader();
    const month = new Date().toISOString().slice(0, 7);
    const res = await fetch(`${APP}/api/reports/monthly?month=${month}`, { headers: { cookie } });
    const buf = Buffer.from(await res.arrayBuffer());
    if (!res.ok || buf.subarray(0, 5).toString() !== "%PDF-") throw new Error(`status ${res.status} ${res.headers.get("content-type")}`);
    writeFileSync(join(OUT, "21-monthly-report.pdf"), buf);
  });
  await step("QR poster PDF downloads", async () => {
    const cookie = await page.cookieHeader();
    const res = await fetch(`${APP}/api/promote/qr?campaign=${d.campaignId}&format=poster&lang=en`, { headers: { cookie } });
    const buf = Buffer.from(await res.arrayBuffer());
    if (!res.ok || buf.subarray(0, 5).toString() !== "%PDF-") throw new Error(`status ${res.status} ${res.headers.get("content-type")}`);
    writeFileSync(join(OUT, "22-qr-poster.pdf"), buf);
  });

  // ---- Desktop
  await page.viewport(1440, 900, false);
  await visit("30-dashboard-desktop", "/dashboard", heading("attention"));
  // Both sidebar menus must open without crashing (a Base UI label outside a Group throws on open).
  const openMenu = async (trigger: string, expectItem: string, shot: string) => {
    const before = problems.length;
    await page.waitFor(trigger, `menu trigger for ${shot}`);
    const box = await page.eval<{ x: number; y: number }>(`(() => { const r = (${trigger}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
      await page.send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 });
    }
    await page.waitFor(byText("[role=menuitem]", expectItem), `"${expectItem}" in the open menu`, 8000);
    await page.screenshot(shot);
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await sleep(300);
    const fresh = problems.slice(before).filter((p) => !/favicon/.test(p));
    if (fresh.length) throw new Error(fresh.join(" | "));
    if (!(await page.eval<boolean>(`!!(${heading("attention")})`))) throw new Error("page content disappeared after opening the menu");
  };
  await step("sidebar workspace menu opens", () =>
    openMenu(`[...document.querySelectorAll("aside button")].find(b => b.innerText.includes("Amala Corner"))`, "Business settings", "30b-workspace-menu-desktop"),
  );
  await step("sidebar account menu opens", () =>
    openMenu(`[...document.querySelectorAll("aside button")].find(b => b.querySelector(".rounded-full"))`, "Account", "30c-account-menu-desktop"),
  );
  await visit("31-complaint-followup-desktop", `/reviews/${d.complaint}`, byText("a", "WhatsApp"));
  await visit("32-promote-desktop", "/promote", heading("Get more reviews"));
  await visit("33-staff-desktop", "/analytics/staff", byText("div,td,li", "Amaka"));
  await visit("34-widget-embed-desktop", `/embed/${d.widgetToken}`, byText("p,blockquote,div", "jollof"));
  await visit("35-widget-embed-dark-grid-desktop", `/embed/${d.widgetToken}?theme=dark&layout=grid`, byText("p,blockquote,div", "jollof"));
  await visit("36-admin-overview-desktop", "/admin", byText("h1,h2", "Platform"));
  await visit("37-admin-businesses-desktop", "/admin/businesses?q=Amala", byText("a,td", "Amala Corner"));
  await visit("38-admin-business-detail-desktop", `/admin/businesses/${d.businessId}`, byText("h1,h2", "Amala Corner"));
  await visit("39-admin-referrals-desktop", "/admin/referrals", byText("td,div", "Bisi"));

  ws.close();
}

async function cleanup() {
  for (const b of businesses) {
    const { error } = await admin.from("businesses").delete().eq("id", b);
    if (error) console.log("cleanup: business delete failed:", error.message);
  }
  for (const u of users) {
    const { error } = await admin.auth.admin.deleteUser(u);
    if (error) console.log("cleanup: user delete failed:", error.message);
  }
  for (const p of procs) killTree(p);
  await sweepLeftovers().catch(() => 0);
  console.log(`cleanup done (${users.length} throwaway users and ${businesses.length} businesses removed)`);
}

try {
  await main();
} catch (e) {
  steps.push(`FAIL  aborted: ${e instanceof Error ? e.stack : e}`);
} finally {
  await cleanup();
  for (const s of steps) console.log(s);
  if (problems.length) {
    console.log("\nBrowser problems:");
    for (const p of [...new Set(problems)]) console.log("  " + p);
  }
  const failed = steps.filter((s) => s.startsWith("FAIL")).length + (problems.length ? 1 : 0);
  console.log(`\n${steps.length - steps.filter((s) => s.startsWith("FAIL")).length} steps passed, ${failed} failed. Screenshots in ./${OUT}`);
  process.exit(failed ? 1 : 0);
}

