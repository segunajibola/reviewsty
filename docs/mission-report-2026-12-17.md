# Reviewsty: autonomous development mission report

Date: 2026-12-17. Nothing was committed, pushed or deployed, and no production record was changed.

> **Update, same day:** the owner approved migration 8 and it was **applied to the live Supabase project**. After that:
> - A read-only check confirmed the new tables, plan features, annual prices, and that the admin and contact data stay closed to anonymous users.
> - `test:live` ran 3 times against the current build. Two runs passed 25/25. One run, straight after the migration, failed once on the public page (500), which then passed twice; the real cause wasn't logged.
> - The public-campaign loader now logs the database error, so a repeat failure can be diagnosed.
> - Existing reviews are not re-evaluated for "needs attention"; only new or re-analysed reviews are flagged.
> - The code itself is still **not deployed**: the live site runs the old code until you push and Vercel builds it.

## The one thing to know first

All 16 features rely on **migration 8** (`supabase/migrations/20261218000001_growth_features.sql`). That migration is written and tested in an in-memory Postgres (PGlite) but **not applied to the live Supabase project**. It only adds things: no drops and no deletes.

Until it is applied:
- The app behaves exactly as before. The live smoke test passed 25/25 against production with the new code.
- New screens show a "needs a database update" notice.

So none of the new features work in production yet, whatever its status below.

"Browser-tested" below means the page was opened in a browser. Almost none of the new pages were, because doing that needs migration 8 on a real database and a signed-in account.

## Ten most valuable changes

1. **Needs-attention flags and complaint follow-up.** The database flags any review rated 2 or below, or with negative sentiment. The dashboard shows the open count. The owner contacts the customer through a WhatsApp link (only with the customer's consent; the phone number is readable only by owners and admins) and resolves the complaint with a note.
2. **Google review button for every customer.** It is never gated on rating or sentiment, and it is hidden when no link is set.
3. **Printable QR materials.** A4 poster, two-sided table tent, sticker sheet and receipt slip, in 5 languages. Every format was decoded back to the exact URL from a rendered page.
4. **Platform admin at `/admin`.** A server-side email allowlist (confirmed emails only), 404 for everyone else, and revenue counted only from verified real payments, with complimentary plans shown separately.
5. **Yearly plans at 10× monthly.** Exactly 12 months per payment, verified on the server, and renewals extend a running period.
6. **Referral tracking that can't be gamed.** It qualifies only after a verified, non-demo payment. Self-referrals and referrals by team members are rejected, and each business gets one reward only.
7. **Public page in 5 languages, plus a low-data mode.** Saved drafts, an offline message, and the customer's own words are never altered.
8. **Monthly PDF report.** Built from real data, with comparisons only when both months have at least 5 reviews.
9. **Message templates.** WhatsApp, SMS and email, for restaurant, salon and freelancer, after a purchase or service. Copy-only, always including the link, with no incentives.
10. **Website widget and new share-card designs.** The widget shows only reviews the customer agreed to share and the owner shared, and can be switched off.

## 1. Features completed

| Feature | Status |
|---|---|
| E. QR materials (PDF generation) | COMPLETED AND TESTED. Rendered, visually checked and QR-decoded. The download page itself was not opened in a browser. |

No other feature counts as completed: each still needs migration 8 applied and a browser check.

## 2. Features partially completed

| Feature | Status | What's missing |
|---|---|---|
| A. Admin panel | IMPLEMENTED BUT NOT FULLY TESTED | SQL functions tested; pages not browser-tested; `PLATFORM_ADMIN_EMAILS` not set |
| B. Google review button | IMPLEMENTED BUT NOT FULLY TESTED | DB and validation tested; UI not browser-tested |
| C1. Needs-attention dashboard, filter and count | IMPLEMENTED BUT NOT FULLY TESTED | Trigger tested; UI not browser-tested |
| C2. Browser push alerts | BLOCKED BY EXTERNAL CONFIGURATION | No VAPID keys; never sent a real notification |
| D. Complaint resolution | IMPLEMENTED BUT NOT FULLY TESTED | RLS, resolution and who/when tested; UI not browser-tested |
| F. Multilingual public pages | IMPLEMENTED BUT NOT FULLY TESTED | Pidgin, Yorùbá, Igbo and Hausa text is a first draft that needs native-speaker review |
| G. Voice-note reviews | BLOCKED BY EXTERNAL CONFIGURATION | No OpenAI key; never transcribed real audio |
| H. Message templates | IMPLEMENTED BUT NOT FULLY TESTED | Content unit-tested; copy UI not browser-tested |
| I. Low-data mode | IMPLEMENTED BUT NOT FULLY TESTED | Not browser-tested |
| J. Website widget | IMPLEMENTED BUT NOT FULLY TESTED | RPC tested; route returns the "turned off" state when migration 8 is missing (checked) |
| K. Branded share cards | IMPLEMENTED BUT NOT FULLY TESTED | Existing square card passes the live test; the new styles weren't viewed |
| L. Staff mentions | IMPLEMENTED BUT NOT FULLY TESTED | Matching and DB guard tested; UI not browser-tested |
| M. Monthly PDF report | IMPLEMENTED BUT NOT FULLY TESTED | PDF rendered and checked with sample data; not run on a real account |
| N. Getting-started checklist | IMPLEMENTED BUT NOT FULLY TESTED | Logic unit-tested |
| O. Annual plans | BLOCKED BY EXTERNAL CONFIGURATION | Period maths and price tested; no Paystack keys or annual plan codes; no real or test-mode payment made |
| P. Referral programme | PARTIALLY IMPLEMENTED | Tracking, qualification and a one-click admin reward are done and DB-tested. Automatic rewards were deliberately not built: they alter paid periods, so a person approves each one. |

## 3. Features not started

- A browser-based UI/UX audit of every page: NOT IMPLEMENTED. I reviewed the code paths only.
- Automated WhatsApp/SMS sending: deliberately not built, as the mission required.
- Proration on upgrades: not changed (it was a limitation before this mission).

## 4. Pages improved

- **Dashboard:** getting-started checklist and a "Needs attention" panel (open count, the 3 latest, resolved in the last 30 days).
- **Reviews list:** attention filter and badges.
- **Review detail:** follow-up section (WhatsApp and call links, Resolve, Reopen, Track), plus language and voice notes.
- **Public review page:** language picker, low-data mode, Google invite after submitting, contact consent, voice, saved drafts, offline handling.
- **Billing:** Monthly/Yearly toggle with the saving shown.
- **Analytics:** Staff and Monthly report buttons.
- **Navigation:** "Get More Reviews", "Monthly Report" and "Platform Admin" (admins only).
- **New pages:**
  - `/promote` (QR materials and templates) and `/reports`;
  - `/settings/{google,alerts,widget,staff,referrals}` and `/analytics/staff`;
  - `/admin` (overview, businesses, business detail, referrals) and `/embed/[token]`.

## 5. Bugs discovered and fixed

- **`web-push` default import broke the production build.** `tsc` passed but the Turbopack build did not. Switched to a namespace import and checked it at runtime.
- **Removed team members would still get push alerts.** Alerts now go only to current members.
- **A self-referral insert broke a check constraint.** It now returns "rejected" early.
- **A route file exported a constant**, which Next.js doesn't allow. Moved it out.
- **`after()` callback read request headers** through `siteOrigin`. Alerts now use the configured site URL.
- **Hydration mismatch in the voice-support check.** Now uses `useSyncExternalStore`.
- **Security headers:**
  - The microphone was blocked on the public page. It is now allowed on `/r/*` only.
  - `DENY` framing would have broken PDF previews. Changed to `SAMEORIGIN`, with `/embed` frameable.
- **Service worker icon pointed at a missing file.**
- **Yorùbá tone marks landed in the wrong place in PDFs.** Combining marks are now dropped, which is a documented limitation.
- **React Hook Form `watch`** was incompatible with the React compiler lint. Replaced with `form.subscribe`.

## 6. Admin panel

`/admin` is guarded by `requirePlatformAdmin()` in the layout, in every page and in every admin action. It needs a signed-in user with a **confirmed** email on `PLATFORM_ADMIN_EMAILS`; everyone else gets a 404. Being a business owner grants nothing.

Data comes from service-only SQL functions (`platform_metrics`, `platform_businesses`) called only after that check. The service key never reaches the browser.

What it shows:
- businesses, by plan;
- active subscriptions;
- complimentary plans;
- verified revenue (excluding demo, failed and zero-amount payments);
- reviews and AI usage;
- business search and plan filter;
- a business detail page;
- the referral queue, with Apply reward and Reject.

DB tests: users and anon can't call the admin functions, and revenue counts only real payments. The pages were not opened in a browser.

## 7. Google review integration

- **Setting the link:** the owner sets it in Settings → Google. Only https Google addresses are accepted: google.com, google.com.ng, g.page, goo.gl and g.co.
- **Where it appears:** after **every** submission, for every customer. No rating, sentiment or AI result decides who sees it. It is hidden when no link is set.
- **Tests:** the DB tests check the link is exposed with no rating condition and on the free plan, and that members (not owners) can't change it.

## 8. Complaint management

- **Flagging and resolving:**
  - A database trigger opens attention on a rating of 2 or below or negative sentiment, and never reopens a resolved review.
  - Resolving records the note, the time and the user.
  - Owners and admins can resolve, reopen, or flag any review for follow-up.
- **Contact details:**
  - The customer can tick an optional consent box and leave a phone number.
  - It is stored in `review_contacts`, which only owners and admins can read, and only the server can write.
- **Messaging:** WhatsApp link with a polite pre-filled message (0803… becomes 234803…); the owner presses send themselves.
- **Tests:** covered by DB tests.

## 9. Notification implementation

- **Delivery:** opt-in per device (`/settings/alerts`) through the service worker in `public/sw.js`. Each user can register up to 10 devices and pause or remove any of them. There is a "send test alert" button.
- **One alert per review:** claimed atomically through `alerted_at`.
- **Privacy:** no customer words in the notification, because lock screens are public. Only current team members receive it.
- **Cleanup:** subscriptions are deleted on 404/410 or after 5 failures.
- **Status:** **Not tested with real keys**, because there are no VAPID keys yet. Without them the settings page says so, and the dashboard panel works without push.

## 10. QR and PDF generation

- **Library:** pdf-lib with the bundled Geist font.
- **Formats:** A4 poster, table tent (top half printed upside down, so it reads correctly when folded), 8-up sticker sheet and 80 mm receipt.
- **Logo:** included only on plans with branding, and only for PNG or JPG logos.
- **Language:** the material uses the business's chosen language.
- **Verification:**
  - Unit tests: all 4 formats × 5 languages produce valid one-page PDFs, and the QR PNG decodes.
  - Rendered pages: poster, receipt, both halves of the tent and a sticker cell all decode to the exact link.
- **Limitation:** tone marks are dropped in PDFs, and ₦ prints as "NGN".

## 11. Multilingual support

- **Languages:** English, Pidgin, Yorùbá, Igbo and Hausa on the public page (`?lang=`), stored on each review.
- **Questions:** default questions are translated. Custom questions are shown as the owner wrote them.
- **The customer's text:** never translated or changed.
- **AI analysis:** told to keep quotes verbatim and lower its confidence when unsure.
- **Rule-based analysis:** for Yorùbá, Igbo and Hausa it uses the star rating only, and the summary says so.
- **Signed transcripts:** the English opener is unchanged, so they keep verifying.
- **Caveat:** **the non-English text is my draft and needs review by native speakers before launch.**

## 12. Voice-note implementation

- **Availability:** Pro and Business. The customer can record up to 60 s at 32 kbps, play it back, re-record, and edit the transcript before submitting.
- **Server only:** the key never reaches the browser. The server checks in this order: rate limit (6 per 10 min), campaign open and voice enabled, OpenAI configured.
- **Audio checks:** type and size (2 KB–1 MB).
- **Cost controls:** duplicate audio isn't sent again for 15 minutes, a daily budget applies, and every call is logged.
- **Retention:** audio is never stored.
- **Status:** **BLOCKED.** It has never transcribed real audio. Without a key the record button is hidden.

## 13. Website widget

- **Embedding:** an iframe at `/embed/<token>` with an unguessable token. Options: light or dark theme, how many reviews, list or grid. The builder in Settings → Widget gives the snippet, and the widget can be switched off.
- **Content:** only consented, shared, active reviews, with customers labelled "A customer". No keys or private data are exposed.
- **Headers and caching:** `frame-ancestors *` on `/embed` only; every other page is `SAMEORIGIN`. The page revalidates every 5 minutes.

## 14. Staff recognition (Business)

- **Names:** the owner adds names and aliases.
- **Matching:** whole-word Unicode matching. Question lines are ignored, and the quote is the exact sentence.
- **Database guard:** a trigger **rejects** any mention whose name isn't in the review and drops quotes that aren't verbatim.
- **Display:** with fewer than 5 mentions a person shows as "too few to judge". Evidence quotes and sample sizes are shown, and one review never decides a verdict.
- **Rescan:** the owner can rescan the last 500 reviews.

## 15. Annual billing

- **Price:** `annual_price_kobo` = 10 × monthly, set in the migration.
- **Checkout:** offers yearly only when the annual price exists. The amount comes from the database, never from the browser.
- **Activation:** happens only after server-side verification and gives exactly 12 months, with month-end clamping. A yearly renewal of the same plan extends the running period. The existing idempotent activation path prevents double activation.
- **Webhooks:** map annual Paystack plan codes.
- **Status:** **no real or test payment was made.** It needs Paystack keys and annual plan codes (see the README).

## 16. Referral programme

- **Sharing:** each business gets a code and a link (`/register?ref=CODE`). A cookie carries it to business creation.
- **Rules:**
  - `record_referral` rejects self-referral and referral by the referrer's own team members (recorded with the reason), ignores unknown codes, and allows one referral per business.
  - `qualify_referral` needs a successful, non-demo payment with an amount above zero.
  - `apply_referral_reward` works only once, on qualified referrals. It extends a running paid period by a month, or otherwise grants one month of Pro.
- **History:** the referrer sees their history and its statuses. The referred business can't see the referrer's history.
- **Rewards:** applied by an admin, not automatically. This is a deliberate safety choice, because rewards change paid periods.

## 17. AI improvements

- **Language rules** in prompts: quotes stay verbatim, and confidence is lower when the language is uncertain. Replies in the conversation follow the customer's language.
- **Rule-based analyser:** no longer guesses at Yorùbá, Igbo or Hausa words.
- **Budgets and logging:** new AI features (`transcription`, `staff_mentions`) have their own daily budgets and usage logging.
- **Staff mentions:** come from deterministic name matching, not AI inference, so no names are invented.
- **Not done:** I did not re-tune the core analysis prompts, and nothing was tested against real OpenAI (there is no key).

## 18. Security improvements

- **Admin access:** a server-side, confirmed-email allowlist, checked in every page and action, never only on the client.
- **Database access:**
  - New tables all use RLS.
  - Contact phone numbers are readable only by owners and admins, and only the server can write them.
  - Push subscriptions are private to their user.
  - Column-level grants allow only the new editable fields.
  - Admin, widget and referral functions can be called only with the service role.
- **Staff mentions:** fabricated names and quotes are rejected in the database.
- **Alerts:** contain no customer text, go to current members only, and each review alerts once.
- **Headers:** microphone allowed only on `/r/*`; framing allowed only on `/embed`.
- **Voice endpoint:** rate-limited, size-checked and type-checked, with the key kept on the server.
- **Referrals:** guarded against self-referral, demo payments and duplicate rewards.
- **No weakening:** no existing policy was relaxed.

## 19. Performance improvements

- **Low-data mode:** no logo or chat, and a plain form.
- **Voice:** audio recorded at 32 kbps with a 1 MB cap.
- **Widget:** the page is cached for 5 minutes.
- **On-demand work:** PDFs are generated only when requested, and the monthly report reads a single month range.
- **Not measured:** no load or Lighthouse measurements were taken.

## 20. Tests executed and actual results

| Command | Result |
|---|---|
| `npm run check` (typecheck, lint, unit, DB, build) | **passed** |
| `npm run test:unit` | **45 passed, 0 failed** |
| `npm run test:db` (PGlite, all 8 migrations) | **164 passed, 0 failed** (109 existing + 55 new) |
| `npm run build` | **passed** after fixing the `web-push` import |
| `npm run test:live` (new code on `next start` against production Supabase, which had no migration 8 at the time) | **25 passed, 0 failed**. It used a throwaway user and deleted everything it created. |
| `npm run test:live` after applying migration 8 | 1st run 24/25 (public page 500, once), then **25/25** twice |
| New routes, signed out | `/admin`, `/promote`, `/reports`, `/settings/alerts` and the PDF APIs redirect to login. `/register?ref=` sets the cookie. `/embed/<bad>` shows "turned off". The headers were checked. |
| Rendered PDFs | poster (yo), tent (en, both halves), sticker (ha), receipt (pcm) and report: visually checked, and every QR decoded to the exact URL |

## 21. Tests that could not be executed

- **Migration 8 on real Supabase.** Not applied, as instructed.
- **Any signed-in browser walkthrough of the new pages.** Needs migration 8 on a real database.
- **Real push notifications.** No VAPID keys; never sent to a real browser or phone.
- **Voice transcription.** No OpenAI key.
- **Yearly Paystack checkout and webhooks.** No Paystack keys or annual plan codes.
- **Real AI analysis in Pidgin, Yorùbá, Igbo and Hausa.**
- **Native-speaker review** of the translations.
- **Printing the PDFs and scanning them with a phone.** Decoding was done from rendered images only.
- **Embedding the widget on an outside site.**

## 22. External credentials and configuration still required

- **Supabase:** review and apply migration 8 to `jqyykmoejjakuowlhxnx`.
- **Platform admin:** `PLATFORM_ADMIN_EMAILS` in `.env.local` and in Vercel.
- **Push alerts:** `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT`. Generate the keys with `npx web-push generate-vapid-keys`.
- **Voice:** `OPENAI_API_KEY`; `OPENAI_TRANSCRIBE_MODEL` is optional.
- **Paystack:** `PAYSTACK_SECRET_KEY`, the webhook URL, and `paystack_annual_plan_code` for Pro and Business.

`.env.example` documents all of them and contains no real values.

## 23. Database migrations created

- **File:** `supabase/migrations/20261218000001_growth_features.sql` (migration 8).
- **New tables:** `review_contacts`, `push_subscriptions`, `staff_members`, `review_staff_mentions` and `referrals`.
- **Changed tables:** new columns on `businesses`, `reviews`, `subscription_plans`, `payment_transactions` and `subscriptions`.
- **Triggers:** attention status and staff-mention checks.
- **Functions:** `public_campaign` and `business_entitlements` recreated; `public_widget`, `mark_onboarding_step`, `record_referral`, `qualify_referral`, `apply_referral_reward`, `platform_metrics` and `platform_businesses` added.
- **Plan features:** `voice_reviews` for Pro and Business; `staff_mentions` for Business.
- **Status:** non-destructive. Tested in PGlite only. **Not applied.**

## 24. Files changed

**New**
- **Migration:** the migration 8 file.
- **Libraries in `src/lib`:**
  - `push.ts`, `admin.ts`, `staff.ts`, `whatsapp.ts`, `templates.ts`, `checklist.ts`, `reports.ts` and `public-widget.ts`;
  - `i18n/public.ts`;
  - `pdf/text.ts`, `pdf/qr-materials.ts` and `pdf/report.ts`.
- **Routes:** `api/public/r/[slug]/transcribe`, `api/promote/qr`, `api/reports/monthly` and `embed/[token]`.
- **Admin pages:** `admin/` (layout, overview, businesses, business detail, referrals).
- **App pages:**
  - `settings/{google,alerts,widget,staff,referrals}`;
  - `analytics/staff`;
  - `promote/` (page, QR materials, templates);
  - `reports/`.
- **Public page component:** `r/[slug]/voice-recorder.tsx`.
- **Actions:** `actions/growth.ts` and `actions/admin.ts`.
- **Components:** `push-toggle.tsx`, `growth-forms.tsx`, `widget-builder.tsx` and `checklist.tsx`.
- **Assets:** `public/sw.js` and `src/assets/fonts/Geist-Regular.ttf` (with its README).
- **Tests:** `tests/unit/growth.test.mts` and `tests/unit/pngjs.d.ts`.
- **Docs:** this report.

**Modified**
- **Types and config:**
  - `src/types/db.ts`;
  - `src/lib/{plans,validation,server-env,constants,auth}.ts`;
  - `src/components/app/bits.tsx`;
  - `next.config.ts`, `.env.example`, `README.md` and `package.json` (web-push, pdf-lib, @pdf-lib/fontkit; dev: @types/web-push, jsqr).
- **AI and processing:**
  - `src/lib/ai/{client,prompts,services,fallback}.ts`;
  - `src/lib/reviews/process.ts`.
- **Public routes and page:**
  - the public submit and conversation routes;
  - `r/[slug]/page.tsx` and `review-form.tsx`.
- **App pages:**
  - the dashboard and the analytics overview;
  - the review detail page and its share panel;
  - the reviews filters.
- **Review list and share cards:**
  - `src/lib/review-query.ts`;
  - `src/components/app/review-list.tsx`;
  - `src/lib/share-card.tsx` and `s/[token]/image/route.tsx`.
- **Shared components:**
  - `settings-nav.tsx`, `share-panel.tsx` and `app-shell.tsx`;
  - `(app)/layout.tsx`.
- **Billing:**
  - `src/lib/billing/{periods,service}.ts`;
  - `actions/billing.ts` and `billing/page.tsx`.
- **Sign-up and referrals:** `src/proxy.ts` and `actions/business.ts`.
- **Tests:** `tests/db/rls.test.mts`.

## 25. Known issues

- The new code is not deployed yet. Migration 8 is applied.
- A one-off 500 on the public page happened straight after the migration; the cause wasn't captured. It now logs the database error if it happens again.
- Existing reviews aren't flagged for attention; only new or re-analysed ones are.
- The non-English public-page text is unreviewed.
- PDFs drop tone marks (ṣ prints as s, ẹ̀ as e) and print ₦ as "NGN". The web pages are correct.
- Push, voice and yearly Paystack are unverified with real services.
- Referral rewards are applied manually.
- `/api/promote/qr` and `/api/reports/monthly` redirect signed-out requests to the login page instead of returning a 401. This is harmless, but it isn't a clean API response.
- The alert device limit (10) counts an existing device too, so re-subscribing a browser at the limit is refused until one device is removed.
- A full browser UX audit was not done.

## 26. Recommended next actions

1. ~~Apply migration 8~~ (done 2026-12-17).
2. Set `PLATFORM_ADMIN_EMAILS` locally, then sign in and walk through `/admin`, the dashboard, the review follow-up, `/promote`, `/reports` and each new settings tab.
3. Print a poster, a tent and a sticker sheet, and scan them with two or three phones.
4. Have native speakers review `src/lib/i18n/public.ts`.
5. Generate VAPID keys, turn on alerts on your phone, and submit a 1-star test review.
6. Add the OpenAI key and test voice on an Android phone and an iPhone.
7. Set up Paystack test keys and annual plan codes, then run a monthly and a yearly test payment and replay the webhook.
8. Run a test referral end to end with Paystack test mode, then apply the reward in `/admin/referrals`.
9. Then commit, push and deploy, adding the new env vars in Vercel.
