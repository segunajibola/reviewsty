# Reviewsty

Review collection and business improvement for small businesses, freelancers and service providers.

Businesses create a review campaign and share it as a link, QR code or WhatsApp message. Customers answer on a mobile page with no login, either through a short AI-guided chat or a simple form. Each review is analysed, recurring themes become evidence-backed insights, and insights turn into improvement plans, learning resources and a scorecard that tracks progress.

Stack: Next.js 16 (App Router), TypeScript, Tailwind 4, shadcn/ui (Base UI), Supabase (Postgres, Auth, Storage), OpenAI, React Hook Form, Zod, Recharts and Paystack.

---

## Quick start

```bash
npm install
cp .env.example .env.local      # then fill in the Supabase block
npm run dev                     # http://localhost:3000
```

Without Supabase credentials, the landing page still renders and every app page redirects to `/setup`, which explains what is missing.

### 1. Supabase

1. Create a project at supabase.com.
2. Apply the migrations in `supabase/migrations`, in filename order. Either:
   - use the Supabase CLI: `supabase link --project-ref <ref>`, then `supabase db push`. If the direct database host is unreachable (it is IPv6-only), use the session pooler connection string with `--db-url`; or
   - paste each file into the SQL editor, in order.
3. In **Authentication → URL configuration**:
   - Set **Site URL** to `NEXT_PUBLIC_SITE_URL`.
   - Add `<site>/auth/confirm` to the redirect URLs. It handles sign-up confirmation and password recovery, with both `token_hash` and PKCE `?code=`.
4. Copy the project URL, publishable key and service-role (secret) key into `.env.local`.

The migrations do the following:
- Create every table with RLS on.
- Revoke the default privileges from `anon` and `authenticated`, then grant back only what is needed (column-level where it matters).
- Seed the three plans, the platform guides, curated book titles and search suggestions.
- Create the public `brand-logos` storage bucket.

### 2. OpenAI (optional)

Set `OPENAI_API_KEY`. Model ids are configurable through `OPENAI_MODEL` (replies, testimonials, insights; default gpt-5.4-mini) and `OPENAI_MODEL_FAST` (per-review analysis and follow-up questions; default gpt-5.4-nano). Check that they exist on your account. Per-plan AI limits, models and reasoning effort per task are set in `src/lib/ai/cost-policy.ts`.

Without a key, or on plans without AI features, a rule-based keyword analyser and pre-written improvement playbooks are used instead. They are always labelled in the UI as "rule-based", never presented as AI.

### 3. Payments

There are three modes, shown on the Billing page:

| Mode | When | What happens |
|---|---|---|
| Paystack | `PAYSTACK_SECRET_KEY` set | Real checkout. The callback **and** the webhook verify each payment with the Paystack API before the plan changes. |
| Demo | `BILLING_DEMO_MODE=true`, not production | A clearly labelled simulated checkout (`/billing/demo-checkout`) with "success" and "failed" buttons. It goes through the same server-side verification path. |
| Unconfigured | neither | Upgrades are disabled with an explanation. |

Paystack setup:

1. In the Paystack dashboard, set the webhook URL to `<site>/api/webhooks/paystack`.
2. For automatic monthly renewals, create a monthly Plan in Paystack for each paid plan, then store its code:
   ```sql
   update subscription_plans set paystack_plan_code = 'PLN_xxx' where code = 'pro';
   update subscription_plans set paystack_plan_code = 'PLN_yyy' where code = 'business';
   ```
   Without plan codes, each payment buys one month. The owner sees "Paid through …" and can renew manually.

Plan prices, limits and features live in the `subscription_plans` table and can be changed there. `price_kobo` is in kobo, so ₦5,000 is `500000`.

**Yearly billing** (needs migration 8). Yearly costs 10 × monthly (`annual_price_kobo`, two months free) and buys 12 months. A yearly renewal of the same plan extends the running period. For automatic yearly renewals, create an *annually* Plan in Paystack for each paid plan and store its code:
```sql
update subscription_plans set paystack_annual_plan_code = 'PLN_aaa' where code = 'pro';
update subscription_plans set paystack_annual_plan_code = 'PLN_bbb' where code = 'business';
```
Without annual codes, a yearly payment is a one-off charge for 12 months. The amount always comes from the database, never from the browser, and the period is set only after Paystack verifies the payment. Yearly checkout has not yet been tested against real Paystack keys.

### 4. Browser alerts (optional)

Owners can get a browser notification when a review needs attention (rating of 2 or below, or negative sentiment). Generate keys once with `npx web-push generate-vapid-keys`, then set:

| Variable | Value |
|---|---|
| `VAPID_PUBLIC_KEY` | public key, read on the server and passed to the page (the old name `NEXT_PUBLIC_VAPID_PUBLIC_KEY` still works) |
| `VAPID_PRIVATE_KEY` | private key (server only) |
| `VAPID_SUBJECT` | `mailto:` address or site URL |

Without them, the alerts settings page says alerts aren't set up. The dashboard's "Needs attention" panel works either way. Notifications never contain the customer's words. Each review alerts at most once, only current team members are notified, and dead subscriptions (404/410, or 5 failures) are removed.

### 5. Voice reviews (optional, Pro and Business)

Set `OPENAI_API_KEY`. `OPENAI_TRANSCRIBE_MODEL` defaults to `gpt-4o-mini-transcribe`. Customers record up to 60 seconds. The server transcribes it, and the customer checks and edits the text before submitting.

- **Retention:** audio is never stored. It is held in memory for one request and discarded, and only the text the customer submits is saved.
- **Cost controls:** 1 MB cap, 6 transcriptions per visitor every 10 minutes, duplicate audio is not re-sent for 15 minutes, a daily platform budget (`transcription` feature in `src/lib/ai/client.ts`), and every call is logged in `ai_usage_logs`.
- Without a key, the record button is hidden. Voice transcription has **not** been tested with a real OpenAI key yet.

### 6. Platform admin

`PLATFORM_ADMIN_EMAILS` is a comma-separated allowlist. Only signed-in users with a confirmed email on the list can open `/admin`. Everyone else gets a 404. Being a business owner never grants admin. Admin data is read with the service role through service-only SQL functions, after the server-side check.

Revenue on `/admin` counts only verified, non-demo, successful payments. Complimentary plans (period end with no payment) are counted separately as "complimentary", never as revenue.

### Deploying migration 8

`supabase/migrations/20261218000001_growth_features.sql` adds every feature in the next section. It only adds columns, tables, functions and policies. It drops and deletes nothing, and existing rows get defaults. It was applied to the live project on 2026-12-17. For a new project, apply it with the others. Until it is applied, the app keeps working as before: new screens show a "needs a database update" notice, and new submission fields are skipped.

---

## Plans and limits

| | Free | Pro | Business |
|---|---|---|---|
| Price / month | ₦0 | ₦5,000 | ₦15,000 |
| Reviews / month | 30 | 300 | 1,000 |
| Active campaigns | 1 | Unlimited | Unlimited |
| Share reviews to social media | ✓ | ✓ | ✓ |
| AI chat, analysis, insights, recommendations, responses, learning, plans, testimonials, CSV export | — | ✓ | ✓ |
| Advanced insights, scorecard, trends, branding, team (10), locations (10) | — | — | ✓ |

- **Only submitted reviews count.** Visits and QR scans are stored separately and never touch the allowance.
- **Monthly period** = calendar month in **Africa/Lagos** time. `app.usage_timezone()` in the first migration is the single place to change it.
- The allowance check and the increment both happen atomically inside the `submit_review` database function, so concurrent submissions can't exceed the limit.
- When the limit is reached, the public page tells customers that feedback is temporarily unavailable, and the owner sees an upgrade prompt.
- Upgrades start a fresh one-month period immediately, with no proration. Downgrades and cancellations take effect at the end of the paid period.
- After a downgrade, existing campaigns are kept but only the oldest allowed number keep accepting reviews.

---

## Growth features (migration 8)

| Feature | Where | Notes |
|---|---|---|
| Google review button | Settings → Google; public page | Shown to **every** customer after they submit, whatever their rating or sentiment. Never gated. Hidden when no link is set. Only https Google addresses are accepted. |
| Needs attention | Dashboard, Reviews filter, review page | Opened by the database on a rating of 2 or below or negative sentiment. Never reopened automatically once resolved. |
| Complaint follow-up | Review page | Optional, consented phone number, readable only by owners and admins (RLS). A WhatsApp link with a pre-filled message that the owner sends themselves; nothing is sent automatically. Resolve with a note; who resolved it and when is recorded. |
| QR materials | Get More Reviews | A4 poster, table tent (two-sided), sticker sheet (8 per A4) and 80 mm receipt PDF, in 5 languages. Every format was checked by decoding the QR from a rendered page. |
| Languages | Public page `?lang=en\|pcm\|yo\|ig\|ha` | English, Pidgin, Yorùbá, Igbo and Hausa interface text. **The non-English text is a first draft and needs review by native speakers.** The customer's own words are never translated or changed. For Yorùbá, Igbo and Hausa, the rule-based analyser uses the star rating only and says so. AI analysis is told to keep quotes verbatim and lower its confidence when unsure. |
| Voice reviews | Public page | See setup step 5. |
| Message templates | Get More Reviews | WhatsApp, SMS (160 characters or fewer) and email, for after a purchase or service, with restaurant, salon and freelancer versions. Copy-only; every template includes the link and none offers incentives. |
| Low-data mode | Public page `?lite=1` | Logo and chat are skipped and the form is plain. Drafts are saved on the device, so a dropped connection loses nothing: the customer sees an offline message and taps Submit again. Nothing is sent in the background. |
| Website widget | Settings → Widget | An iframe at `/embed/<token>` that shows only reviews the customer agreed to share and the owner shared. It can be turned off and needs no keys. Customers are labelled "A customer". |
| Share-card designs | Review → Share | Three styles (classic, bold, minimal) in wide, square and story sizes. |
| Staff mentions (Business) | Analytics → Staff | Only names the owner added **and** the customer actually wrote (the database rejects anything else). Quotes are exact sentences. Under 5 mentions, a person is shown as "too few to judge". |
| Monthly report | Monthly Report | PDF from real data, in Lagos calendar months. Month-to-month comparisons appear only when both months have 5 or more reviews. |
| Getting-started checklist | Dashboard | Computed from real data; can be dismissed and brought back. |
| Referrals | Settings → Referrals; `/register?ref=CODE` | A referral qualifies only after the referred business's first verified, non-demo payment. Self-referrals and referrals by team members are rejected, and each business can be referred once. **Rewards are applied by a platform admin** in `/admin/referrals` (one month added, once) rather than automatically. |

PDF text uses the bundled Geist font (OFL, `src/assets/fonts`). pdf-lib can't place combining marks, so **tone marks are dropped in PDFs** (for example Yorùbá "ẹ̀" prints as "e"), and ₦ prints as "NGN". The web pages show the full text.

## How access is enforced

Every rule is enforced on the server. The UI only mirrors it.

- **Postgres RLS** on every table. Members can only see their own business's rows.
  - AI output, subscriptions, payments and usage counters are writable only by the service role.
  - Paid features such as plans, testimonials, saved resources and team invites are also gated inside RLS policies through `app.has_feature()`.
- **Server Actions and route handlers** call `requireWorkspace()` and `checkFeature()` / `checkManager()` (`src/lib/entitlements.ts`) before restricted work.
- **Public review page.** The browser never talks to the database. `/api/public/r/[slug]/*` routes do the following:
  - rate-limit by IP;
  - check a honeypot field;
  - call `submit_review`, which validates everything again, limits each visitor fingerprint to 5 submissions per hour per campaign, rejects identical repeats within 24 hours and is idempotent on a client submission id.
- **AI conversation transcripts** are HMAC-signed by the server, so a customer can't inject fake "assistant" questions or answers. Only customer-written text is stored as the review content.
- **Prompt-injection hygiene.** Customer text is wrapped in `<customer_feedback>` delimiters, any look-alike tags are neutralised, and the models are instructed to treat it as data.
- **Secrets** are read only in `src/lib/server-env.ts`, which is marked `server-only`.

## AI integrity rules (enforced in code, `src/lib/ai/postprocess.ts`)

- Every model output is parsed with a Zod schema (OpenAI structured outputs). Invalid output gets one corrective retry, then the rule-based fallback is used.
- **Evidence counts are computed from verified review references**, never taken from the model. An insight with no verifiable reviews is discarded.
- **Quotes must appear verbatim** in the cited review, or they are dropped.
- **One or two reviews are an "observation", never a "trend"**, and priority is capped: one review is low, two are at most medium.
- **Learning suggestions are search topics**, linked as search URLs (YouTube, Coursera, Google Books). The seeded library contains only platform-written guides and well-known book titles and authors, with no invented URLs.
- **Testimonials** start from the customer's exact words. If an "original" is not a verbatim excerpt of the review, the database replaces it with the full review text. AI polish is stored separately, never replaces the original, and needs owner approval.
- **Review responses** are drafts only and are never sent automatically.
- **Daily per-business AI budgets** and token logging in `ai_usage_logs`.

## Sharing reviews to social media (all plans)

On a review's page, **Share publicly** creates a public card at `/s/<token>` with buttons for WhatsApp, X, Facebook, LinkedIn and the phone's own share sheet. It also offers a square image download for Instagram and WhatsApp Status. Nothing is posted automatically.

- **Customer consent is required.** The public review form has an unticked box: "<business> may share my feedback publicly". Only reviews submitted with it ticked can be shared, and the business can't tick it on the customer's behalf (the database has no write access for members). Reviews from before this feature can't be shared.
- **Exact words only.** The shared text must be a word-for-word excerpt of the review: it can be shortened but not reworded. The database rejects anything else.
- **Name.** The owner chooses the customer's first name or "A customer". They can't type a different name.
- Only the owner or an admin can share. **Stop sharing** disables the link immediately.
- Link previews (`/s/<token>/opengraph-image`) and the square image (`/s/<token>/image`) are generated on the server. The card page is hidden from search engines.

## Scorecard method

- Category scores (Customer Service, Communication, Product/Service Quality, Pricing and Value, Delivery/Fulfilment) use the per-review category tags: a positive mention counts 1, mixed or neutral counts 0.5 and negative counts 0. The score is that total divided by the number of mentions, × 100.
- Overall satisfaction = (average star rating − 1) / 4 × 100.
- A score appears only with at least 5 mentions or ratings. Otherwise the page shows "Not enough data yet".
- Scores are computed on demand from the analyses, not stored, so they always match the reviews.

---

## Tests

```bash
npm run typecheck   # next typegen + tsc
npm run lint
npm test            # unit + database tests
npm run build
npm run check       # all of the above
```

- `npm run test:unit` runs the pure logic:
  - AI post-processing (quote verification, evidence counts, priority caps, transcript signatures);
  - the fallback analyser and insights;
  - billing period maths and the Paystack signature check;
  - analytics scores and date ranges;
  - prompt sanitising, rate limiting and validation schemas;
  - growth features: staff-name matching, templates, languages, WhatsApp links, the Google link check, QR decoding (jsQR), PDF rendering for every format and language, the monthly report, the checklist and yearly periods.
- `npm run test:db` applies all migrations to an in-memory Postgres (PGlite) with a small Supabase auth stub. It checks RLS, tenant isolation, monthly limits and their reset, campaign limits and downgrades, submission validation, idempotency, rate limits, feature gates, billing tables being server-only, analytics functions and team invitations. Migration 8 adds tests for attention flags and resolution, contact privacy, push subscriptions, staff mentions, the widget, onboarding steps, referrals (self-referral, demo payments, one reward only) and admin functions.

- `npm run test:live` checks a real Supabase project and a running app (`npm run dev` first; set `BASE_URL` for a deployed site). It covers sign-in, onboarding, the public review page, submission and usage counting, background analysis, access rules and review sharing. It uses a throwaway confirmed user and deletes everything it created.

Not covered by automated tests: the real Supabase Auth email flow, live OpenAI calls, real Paystack payments and webhooks, and browser rendering. Check these by hand against a real project (see the checklist below).

### Manual check against a real project

1. Register, confirm the email and complete onboarding. A starter campaign is created.
2. Open the campaign's public link on a phone. Submit through the form and through the chat. Check the review appears and is analysed.
3. Submit 30 reviews on Free and check the 31st is refused, with no change to the counter.
4. Upgrade in demo mode or with the Paystack test keys. Check the plan changes only after verification, and that a replayed webhook changes nothing.
5. With 3 or more reviews on Pro, generate insights. Open one, generate a recommendation, create a plan and tick off actions.

---

## Project layout

```
supabase/migrations/        schema, functions, RLS, storage, seed data
src/app/(auth)/             login, register, password reset
src/app/(app)/              signed-in app (dashboard, campaigns, reviews, insights, plans, learn, analytics, billing, settings)
src/app/r/[slug]/           public review page
src/app/admin/              platform admin (allowlisted)
src/app/embed/[token]/      website review widget
src/app/api/public/         public review endpoints (visit, conversation, submit)
src/app/api/webhooks/       Paystack webhook
src/app/actions/            Server Actions
src/lib/ai/                 prompts, schemas, OpenAI client, post-processing, fallbacks
src/lib/billing/            provider interface (Paystack, demo), periods, service
src/lib/pdf/                QR materials and monthly report PDFs
src/lib/i18n/               public-page languages
public/sw.js                push-notification service worker
tests/unit, tests/db        automated tests
```

Adding Flutterwave means implementing `PaymentProvider` (`src/lib/billing/providers/types.ts`), registering it in `getProvider()` and adding a webhook route. The database already accepts `flutterwave` as a provider.

## Known limitations (first release)

- No automated sending (WhatsApp API, SMS or email). Owners share links and follow-up messages themselves.
- Non-English public-page text needs native-speaker review. PDFs drop tone marks.
- Referral rewards are applied manually by a platform admin.
- Not yet tested with real credentials: browser push (VAPID), voice transcription (OpenAI) and yearly Paystack checkout.
- No proration on upgrades.
- The in-memory rate limiter is per server instance. The database limits per visitor fingerprint hold across instances.
- Team members join through invite links the owner shares. There is no invitation email.
- Light theme only.
