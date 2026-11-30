# OFF DA HOOK — FINAL STAGING EXECUTION RUNBOOK
**Prepared:** November 12, 2026  
**Repository:** `Great-zeon/offdahook`  
**Production Target:** `https://offdahook.vercel.app/`  
**Verified HEAD Commit:** `bd28f5759cf32c4016516b708e08fb9bfd485cab` (`origin/main`)  
**Preserved Stripe/Order-Outbox Baseline:** `ae6b58f418e4f2db66cf797bc8603e9b5358070c`  
**Release Recommendation:** **HOLD PRODUCTION** — Execute isolated staging verification gates `ACT-01` through `ACT-05` after closing owner-dependent inputs and resolving preview-origin handling as documented below.

---

## 1. Evidence Classification & Baseline Integrity

This runbook enforces a strict separation between what is proven locally in the repository and what remains unverified in external infrastructure.

### A. Verified Repository Facts (Inspected Directly)
- **Git Ancestry & Clean Baseline:** Branch `main` is synced with `origin/main` at commit `bd28f5759cf32c4016516b708e08fb9bfd485cab`. Commit `ae6b58f418e4f2db66cf797bc8603e9b5358070c` is verified as an ancestor (`git merge-base --is-ancestor`).
- **Schema Parity:** [`schema.sql`](file:///Users/macos/Downloads/offdahook/schema.sql) and [`OFF_DA_HOOK_CORRECTED_DATABASE_SCHEMA.sql`](file:///Users/macos/Downloads/offdahook/OFF_DA_HOOK_CORRECTED_DATABASE_SCHEMA.sql) are byte-identical (`diff -u` exit `0`).
- **Merchant Fallback Purge:** `grep -rn "offdahooksalon@gmail.com"` across `api/`, `schema.sql`, `OFF_DA_HOOK_CORRECTED_DATABASE_SCHEMA.sql`, `.env.example`, `*.html`, and `main.js` returns zero matches.
- **No Browser Secret Exposure:** Client files (`main.js`, `*.html`) contain zero server credentials (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `ADMIN_PIN`, `CRON_SECRET`). All Stripe keys/PINs are read exclusively via `process.env` in `api/*.js`.
- **Contact/Inquiry Forms Wired:** `#suite-contact-form` ([`index.html`](file:///Users/macos/Downloads/offdahook/index.html#L2654-L2655)), `#contact-page-form` ([`contact.html`](file:///Users/macos/Downloads/offdahook/contact.html#L298-L299)), and `#career-application-form` ([`careers.html`](file:///Users/macos/Downloads/offdahook/careers.html#L714-L715)) submit JSON via `submitSalonForm` ([`main.js`](file:///Users/macos/Downloads/offdahook/main.js#L748-L895)) to `POST /api/contact` ([`api/contact.js`](file:///Users/macos/Downloads/offdahook/api/contact.js)).
- **Report & Onboarding Documentation:** [`OFF_DA_HOOK_FINAL_CONTACT_AND_EMAIL_IMPLEMENTATION_REPORT.md`](file:///Users/macos/Downloads/offdahook/OFF_DA_HOOK_FINAL_CONTACT_AND_EMAIL_IMPLEMENTATION_REPORT.md) and all six onboarding/configuration guides exist in the repository. Five onboarding docs were corrected during release verification to align baseline hashes, test counts (`80/80`), `.env.example` keys, form-wiring status, and `STOREFRONT_URL` Preview behavior with the actual source.

### B. Verified Local Automated Results (Not External Infrastructure Proof)
- **Command Executed:** `/usr/bin/python3 test_payment_integrity_suite.py`
- **Observed Result:** `AUTOMATED TEST RESULTS: 80 PASSED / 80 EXECUTED` (`ALL 80 ZERO-TRUST SCENARIOS PASSED WITH ZERO FAILURES.`)
- **Scope Limitation:** `TC-01`–`TC-80` in [`test_payment_integrity_suite.py`](file:///Users/macos/Downloads/offdahook/test_payment_integrity_suite.py) consist solely of Python unit tests, simulated DB logic tests, simulated Python-thread concurrency tests, and static source/config assertions. Real Node.js execution (`api/*.js`), real PostgreSQL locking/migrations, live Stripe checkout webhooks, and live Resend DNS/SMTP delivery were **not** executed locally.

### C. Remaining Technical Defects & Staging Caveats Found in Source
1. **Preview Origin Rejection in `api/contact.js` (Staging Blocker for `ACT-04`/`ACT-05` Browser Forms):**  
   [`api/contact.js`](file:///Users/macos/Downloads/offdahook/api/contact.js#L22-L27) (`isOriginAllowed`) checks only `STORE_CONFIG.ALLOWED_ORIGINS` (`https://offdahook.vercel.app`, `https://www.offdahookhairsalon.com`, `https://offdahookhairsalon.com`) and `localhost`/`127.0.0.1` — it does **not** check `process.env.STOREFRONT_URL`. Browser form submissions sent from a `https://<preview>.vercel.app` origin include a browser `Origin` header matching the preview hostname and will receive HTTP `403 Forbidden request origin.` until either allowed in code or tested via `localhost` / canonical origin.
2. **Provider Acceptance Flag Timing on `orders` & Decoupled Contact Logs:**  
   - In [`api/_notification-outbox.js`](file:///Users/macos/Downloads/offdahook/api/_notification-outbox.js#L177-L191) and [`api/orders.js`](file:///Users/macos/Downloads/offdahook/api/orders.js#L155-L162), when Resend returns HTTP `200`, `email_status` / `merchant_alert_status` correctly record `'accepted'`, but the booleans `email_receipt_sent` and `merchant_alert_sent` are set to `true` before `email.delivered` arrives from [`api/resend-webhook.js`](file:///Users/macos/Downloads/offdahook/api/resend-webhook.js) (which resets them to `false` only if `bounced`/`complained`/`delayed` arrives later).  
   - In [`main.js`](file:///Users/macos/Downloads/offdahook/main.js#L841), contact/career form confirmations say *"has been dispatched"* when [`api/contact.js`](file:///Users/macos/Downloads/offdahook/api/contact.js#L301) actually returns `status: 'accepted_by_provider'`. Contact submissions are intentionally excluded from `order_notifications`, so [`api/resend-webhook.js`](file:///Users/macos/Downloads/offdahook/api/resend-webhook.js#L121-L123) returns `{ received: true, matched: false }` for contact/career `email_id`s; delivery/bounce checks for `/api/contact` must be verified in Resend Dashboard logs.
3. **Legacy Settings UI Stub & Default PIN Hint in `admin.html`:**  
   [`admin.html`](file:///Users/macos/Downloads/offdahook/admin.html#L602) displays `"Enter PIN (Default: offdahook2026)"`, [`admin.html`](file:///Users/macos/Downloads/offdahook/admin.html#L771) defaults `#settingNewPin` to `value="offdahook2026"`, and [`savePinBtn` / `saveApiKeysBtn`](file:///Users/macos/Downloads/offdahook/admin.html#L1715-L1727) only update browser `localStorage` or display a toast without updating Vercel server variables (`ADMIN_PIN`, `STRIPE_SECRET_KEY`). Actual admin auth in [`api/auth.js`](file:///Users/macos/Downloads/offdahook/api/auth.js) enforces `process.env.ADMIN_PIN` strictly on the server.
4. **Serverless In-Memory Rate-Limit/Dedup Scope:**  
   `ipSubmissions` / `recentHashes` in [`api/contact.js`](file:///Users/macos/Downloads/offdahook/api/contact.js#L15-L20) and `loginAttempts` in [`api/auth.js`](file:///Users/macos/Downloads/offdahook/api/auth.js#L10) live per warm serverless container instance rather than a shared external store.

---

## 2. Email Configuration Audit Summary

Verified directly from [`.env.example`](file:///Users/macos/Downloads/offdahook/.env.example) and `api/*.js`:

| Env Var | Requirement | Verified Source Behavior |
| :--- | :--- | :--- |
| `RESEND_API_KEY` | Server secret | Required for order receipts/alerts ([`_notification-outbox.js`](file:///Users/macos/Downloads/offdahook/api/_notification-outbox.js#L27-L30), [`orders.js`](file:///Users/macos/Downloads/offdahook/api/orders.js#L147)) and contact forms ([`contact.js`](file:///Users/macos/Downloads/offdahook/api/contact.js#L269-L275)). Missing key returns HTTP `503` on `/api/contact` and records retry/failure in `order_notifications`. |
| `RESEND_WEBHOOK_SECRET` | Server secret | Required for Svix signature validation (`v1,base64` HMAC-SHA256 + 300s replay tolerance) in [`api/resend-webhook.js`](file:///Users/macos/Downloads/offdahook/api/resend-webhook.js#L29-L71). Missing secret returns HTTP `503`. |
| `RESEND_FROM_EMAIL` | Public/app config | Defaults in [`_notification-outbox.js`](file:///Users/macos/Downloads/offdahook/api/_notification-outbox.js#L32) to `'Off Da Hook Salon Suites <orders@offdahookhairsalon.com>'`. Used by both order outbox/receipts and `/api/contact`. Must match the Resend-verified sender domain. |
| `MERCHANT_ALERT_EMAIL` | Business config | Mandatory for order/shortfall alerts in [`webhook.js`](file:///Users/macos/Downloads/offdahook/api/webhook.js#L93-L103), [`verify-session.js`](file:///Users/macos/Downloads/offdahook/api/verify-session.js#L142), [`_notification-outbox.js`](file:///Users/macos/Downloads/offdahook/api/_notification-outbox.js#L145-L159), and [`schema.sql`](file:///Users/macos/Downloads/offdahook/schema.sql#L547-L651). Unconfigured value fails closed in outbox (`'UNCONFIGURED_MERCHANT_ALERT_EMAIL'`, `status = 'failed'`). |
| `CONTACT_ALERT_EMAIL` | Optional override | Used by [`api/contact.js`](file:///Users/macos/Downloads/offdahook/api/contact.js#L131-L144) for `contact_request` and `suite_inquiry`; falls back to `MERCHANT_ALERT_EMAIL`, then fails closed with HTTP `503`. |
| `CAREER_ALERT_EMAIL` | Optional override | Used by [`api/contact.js`](file:///Users/macos/Downloads/offdahook/api/contact.js#L131-L144) for `career_application`; falls back to `CONTACT_ALERT_EMAIL`, then `MERCHANT_ALERT_EMAIL`, then HTTP `503`. |

---

## 3. Authoritative Ordered Staging Execution Plan (`ACT-01` – `ACT-05`)

> [!CAUTION]
> **STRICT EXECUTION ORDER:** Do not skip gates or target Production infrastructure. Production Supabase, Production Vercel environment variables, live Stripe mode, live DNS root `MX`/`SPF` mail records, and customer email addresses remain strictly off-limits until all five staging gates produce recorded `PASS` evidence.

---

### Gate `ACT-01` — Isolated PostgreSQL Migration (Staging Supabase)
- **Current Status:** `BLOCKED` / `NOT TESTED` *(Awaiting isolated Staging Supabase project credentials & SQL execution)*
- **Preconditions:**
  1. Dedicated **Staging Supabase** project created (completely separate project URL & database from Production).
  2. Never run the first migration on Production Supabase.
  3. Exact migration file verified locally: [`schema.sql`](file:///Users/macos/Downloads/offdahook/schema.sql) (identical to [`OFF_DA_HOOK_CORRECTED_DATABASE_SCHEMA.sql`](file:///Users/macos/Downloads/offdahook/OFF_DA_HOOK_CORRECTED_DATABASE_SCHEMA.sql)).
- **Destructive / Dependency / Idempotency Review (Observed in `schema.sql`):**
  - Uses `CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, and `ON CONFLICT (id) DO NOTHING` on product seed data.
  - **Constraint Recreations:** Drops and recreates `check_stock_non_negative`, `check_price_non_negative`, and `order_notifications_status_check` (brief lock; non-destructive unless existing rows violate `stock >= 0`, `price >= 0`, or allowed statuses).
  - **Fail-Safe Duplicate Check:** Before creating unique index `idx_orders_stripe_session_uniq` (`WHERE stripe_session_id IS NOT NULL`), a `DO $$` block checks for duplicate `stripe_session_id` rows and raises `MIGRATION BLOCKED` instead of mutating historical payment IDs.
- **Exact Execution Steps:**
  1. If migrating a clone/snapshot containing existing data, inspect `products` (`stock < 0` or `price < 0`) and duplicate `stripe_session_id` rows in `orders` first:
     ```sql
     SELECT id, price, stock FROM products WHERE stock < 0 OR price < 0;
     SELECT stripe_session_id, array_agg(id) FROM orders WHERE stripe_session_id IS NOT NULL GROUP BY stripe_session_id HAVING COUNT(*) > 1;
     ```
  2. Open **Staging Supabase Dashboard → SQL Editor**, paste [`schema.sql`](file:///Users/macos/Downloads/offdahook/schema.sql), and execute (**Run #1**).
  3. Re-run the entire [`schema.sql`](file:///Users/macos/Downloads/offdahook/schema.sql) a second time (**Run #2**) to prove full idempotency on an already-migrated DB.
  4. Verify objects, constraints, indexes, functions, RLS, and seed data:
     ```sql
     SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename IN ('products','orders','webhook_events','checkout_intents','order_notifications');
     SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename IN ('products','orders','webhook_events','checkout_intents','order_notifications') ORDER BY indexname;
     SELECT proname, prosecdef FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND proname IN ('process_paid_order_atomic','record_webhook_failure','deduct_product_stock_atomic','claim_pending_notifications');
     SELECT COUNT(*) AS seeded_products FROM products;
     ```
  5. Confirm unconfigured-merchant fail-closed SQL behavior on a dummy rollback test (`BEGIN; SELECT process_paid_order_atomic(...); ROLLBACK;`) or verify during `ACT-03`.
- **Expected Results:**
  - Run #1 and Run #2 both complete with zero SQL errors.
  - All 5 tables exist with `rowsecurity = true`.
  - Unique partial index `idx_orders_stripe_session_uniq` exists.
  - All 4 `SECURITY DEFINER` RPCs compile cleanly and are executable only by `service_role`.
  - 12 catalog products seeded (or existing rows preserved untouched).
- **Evidence to Capture:**
  - SQL Editor execution transcript / screenshots for Run #1 and Run #2.
  - Verification query outputs showing tables, `rowsecurity = true`, indexes (`idx_orders_stripe_session_uniq`), functions, and row counts.

---

### Gate `ACT-02` — Vercel Preview Configuration
- **Current Status:** `NOT CONFIGURED` *(Blocked on owner staging values + Preview env setup)*
- **Preconditions:**
  1. `ACT-01` Staging Supabase project active (`SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY`).
  2. Stripe Test-Mode secret key (`sk_test_...`) available (`whsec_...` can be added before/immediately after webhook registration in `ACT-03`).
  3. Resend staging API key (`re_...`) + staging authorized test inbox(es) ready.
- **Public Configuration vs. Server-Only Secrets (All 13 Source-Referenced Variables):**
  - **Public / App Config (Non-Secret):**
    - `STOREFRONT_URL` = `https://<exact-vercel-preview-hostname>` *(Required on Preview so `checkout.js` redirects back to Preview rather than Production)*
    - `SUPABASE_URL` = Staging Supabase Project URL
    - `RESEND_FROM_EMAIL` = Resend-verified staging sender (e.g., owner verified domain sender or Resend test sender per Resend account policy)
    - `MERCHANT_ALERT_EMAIL` = Authorized staging test inbox
    - `CONTACT_ALERT_EMAIL` = *(Optional)* Authorized staging contact test inbox
    - `CAREER_ALERT_EMAIL` = *(Optional)* Authorized staging career test inbox
  - **Server-Only Secrets (Never commit, never expose client-side, never print values):**
    - `STRIPE_SECRET_KEY` (`sk_test_...`)
    - `STRIPE_WEBHOOK_SECRET` (`whsec_...` for Preview `/api/webhook`)
    - `SUPABASE_SERVICE_ROLE_KEY` (Staging Supabase `service_role` key)
    - `RESEND_API_KEY` (`re_...`)
    - `RESEND_WEBHOOK_SECRET` (`whsec_...` from Resend Svix webhook for Preview `/api/resend-webhook`)
    - `ADMIN_PIN` (Staging-specific strong PIN; never `offdahook2026`)
    - `CRON_SECRET` (32+ char random string for `/api/notifications-retry`)
- **Exact Execution Steps:**
  1. In **Vercel Dashboard → Project (`offdahook`) → Settings → Environment Variables**, scope all 13 variables strictly to **Preview** (leave **Production** untouched).
  2. Trigger a fresh **Preview Redeploy** of commit `bd28f5759cf32c4016516b708e08fb9bfd485cab` so Serverless Functions load the updated environment.
  3. Capture the exact Preview deployment URL and confirm public storefront loads and `GET /api/products` returns `200` from Staging Supabase.
  4. Verify `GET /api/auth` without token returns `401` (not `503`), confirming `ADMIN_PIN` is loaded without leaking any secret value.
- **Expected Results:**
  - Preview deployment builds cleanly from `bd28f57`.
  - `/api/products` returns staging catalog JSON with no 500/503 errors.
  - Zero secret values printed in browser bundles, network payloads, or logs.
- **Evidence to Capture:**
  - Masked screenshot/checklist of Vercel **Preview** env variable keys present (values blurred/redacted).
  - Preview deployment URL + build commit hash `bd28f57` + HTTP status checks for `/api/products` and `/api/auth`.

---

### Gate `ACT-03` — Stripe Test-Mode Checkout & Webhook Verification
- **Current Status:** `BLOCKED` / `NOT TESTED` *(Depends on `ACT-01`, `ACT-02`, and owner Stripe Test-Mode access)*
- **Preconditions:**
  1. `ACT-01` and `ACT-02` passing.
  2. Stripe Dashboard toggled strictly to **Test mode ON**.
  3. Test Webhook endpoint registered at `https://<preview-domain>/api/webhook` subscribed to:
     - `checkout.session.completed`
     - `checkout.session.async_payment_succeeded`
     - `checkout.session.async_payment_failed`
  4. `STRIPE_WEBHOOK_SECRET` updated in Vercel Preview + Preview redeployed.
- **Exact Execution Steps:**
  1. **Test 3A (Happy Path Checkout):** On `https://<preview-domain>/shop.html`, add an active product (e.g., stock `N`), note starting stock, complete Stripe Checkout with test card `4242 4242 4242 4242`. Confirm redirect to `/shop.html?order=success&session_id=cs_test_...` displays genuine `ODH-...` order ID from `/api/verify-session`.
  2. **Test 3B (Cancelled Checkout):** Start a second checkout and click Back / Cancel on Stripe Hosted Checkout; verify return URL `?order=cancelled` alerts cancellation, preserves cart in `localStorage`, creates zero rows in `orders`, deducts zero stock, and leaves `checkout_intents.status = 'pending'`.
  3. **Test 3C (Duplicate Webhook Protection):** In **Stripe Dashboard → Developers → Webhooks → [Test Endpoint]**, click **Resend** on the `checkout.session.completed` event from Test 3A. Confirm `/api/webhook` returns HTTP `200` (`duplicate: true`) and stock stays `N - purchased_qty` with still only 1 row in `orders`.
  4. **Test 3D (Async Payment Failed & Succeeded Events):** Using **Stripe CLI (`stripe trigger`)** or Stripe Test Clock / supported async payment method in Test mode, verify `checkout.session.async_payment_failed` records `webhook_events.status = 'failed'`, marks matching `checkout_intents.status = 'cancelled'`, creates `0` orders, and deducts `0` stock; verify `checkout.session.async_payment_succeeded` fulfills paid session once.
  5. **Test 3E (Shortfall / Last-Unit Race or Low-Stock Check):** Set a test product stock to `1` in staging admin, complete or simulate `qty > stock` payment if testing shortfall path; confirm `fulfillment_status = 'Backordered_Action_Required'`, `0` stock deduction (never negative), and `merchant_shortfall_alert` + `customer_backorder_notice` rows queued in `order_notifications`.
- **Expected Results:**
  - `checkout_intents` row records exact integer `subtotal_cents`, `shipping_cents = 695`, `total_cents`, linked `stripe_session_id`, and transitions `pending -> completed`.
  - `orders` stores single authoritative row; `products.stock` decrements atomically once.
  - `webhook_events` records `completed`; duplicate delivery does not double-deduct stock.
  - `order_notifications` queues merchant & customer emails cleanly.
- **Evidence to Capture:**
  - Stripe Dashboard Test Webhook delivery logs (HTTP `200` response JSON for initial + replayed event, plus `async_payment_failed` event response).
  - Staging Supabase table exports/screenshots (`orders`, `products`, `checkout_intents`, `webhook_events`, `order_notifications`) before and after checkout.

---

### Gate `ACT-04` — Resend Domain, Webhook & Inbox Delivery Verification
- **Current Status:** `NOT CONFIGURED` / `NOT TESTED` *(Depends on owner domain confirmation, DNS records, and `ACT-02`/`ACT-03`)*
- **Preconditions:**
  1. Owner confirms active mailboxes (`MERCHANT_ALERT_EMAIL`, optional `CONTACT_ALERT_EMAIL` / `CAREER_ALERT_EMAIL`) and sender domain ownership (`offdahookhairsalon.com` or confirmed alternative).
  2. Delegate DNS access granted cleanly (never share passwords).
  3. Domain added in **Resend Dashboard → Domains**, exact DKIM/SPF TXT/MX/CNAME records supplied by Resend added without disturbing existing root `MX` or root `v=spf1` records.
  4. Resend webhook registered for `https://<preview-domain>/api/resend-webhook` subscribed to:
     `email.delivered`, `email.bounced`, `email.complained`, `email.delivery_delayed` -> secret saved to Vercel Preview `RESEND_WEBHOOK_SECRET` + Preview redeployed.
- **Exact Execution Steps:**
  1. **Domain & DNS Check:** Confirm Resend Dashboard shows **Verified** (`SPF` + `DKIM`) using exact Resend-generated DNS records.
  2. **Order Notification Lifecycle (`Test 3A` Order):** Inspect Staging Supabase `order_notifications` and `orders` after `ACT-03` checkout:
     - Verify `order_notifications` transitioned `queued -> processing -> accepted` (with `provider_message_id`) and then via `/api/resend-webhook` to `delivered` (`orders.email_status = 'delivered'` and `orders.merchant_alert_status = 'delivered'`).
     - Confirm actual arrival in both test customer inbox and authorized staging `MERCHANT_ALERT_EMAIL` inbox (no raw HTML leaks/XSS).
  3. **Bounce & Retry Path:** Trigger a test order or admin receipt resend (`PUT /api/orders` `action: 'resend_receipt'`) or Resend test bounce address (`delivered@resend.dev` / `bounced@resend.dev` / `complained@resend.dev` using Resend-documented test addresses only — never invalid external addresses); verify `/api/resend-webhook` updates `order_notifications.status` to `bounced` / `complained` and sets `orders.email_receipt_sent = false`. Also test `POST /api/notifications-retry` with `x-cron-secret: <CRON_SECRET>` when `status = 'retrying'`.
  4. **Contact, Suite & Career Form Dispatch (`/api/contact`):**
     - Note Defect #1 (`api/contact.js` `isOriginAllowed`): if testing from a Preview `.vercel.app` browser origin before updating `isOriginAllowed` to honor `STOREFRONT_URL`, expect HTTP `403` from browser UI; verify honest `403` rejection vs. same-origin `localhost` / Postman (without spoofed untrusted `Origin`) returning `200 { success: true, status: 'accepted_by_provider', providerMessageId }`, and verify actual email arrival in `CONTACT_ALERT_EMAIL` / `CAREER_ALERT_EMAIL` and Resend Dashboard delivery logs.
  5. **Honest Failure Verification:** Temporarily test `/api/contact` with missing `MERCHANT_ALERT_EMAIL` or invalid payload (`website` honeypot / `attachments: [{}]`); confirm `503` / `400` JSON errors rather than false `200` success.
- **Expected Results:**
  - Verified SPF/DKIM in Resend Dashboard.
  - Real inbox delivery verified independently of HTTP `200` acceptance; `order_notifications.status` reaches `delivered` via verified Svix webhook.
  - Bounce/complaint webhooks downgrade `email_receipt_sent` back to `false` accurately.
- **Evidence to Capture:**
  - Resend Dashboard verified domain status screenshot.
  - Resend Webhook event delivery logs (`email.delivered`, `email.bounced`, `email.complained`).
  - Staging Supabase `order_notifications` & `orders` rows showing `provider_message_id` and `status = 'delivered'`.
  - Redacted inbox arrival screenshots for merchant order alert, customer receipt, contact inquiry, suite inquiry, and career application.

---

### Gate `ACT-05` — Deployed Preview Browser QA (Desktop & Mobile)
- **Current Status:** `NOT TESTED` *(Blocked on `ACT-02`, `ACT-03`, `ACT-04`)*
- **Preconditions:** `ACT-01` through `ACT-04` configured on Vercel Preview.
- **Exact Execution Steps:**
  1. **Desktop (1440×900) & Mobile (390×844) Navigation & Storefront (`index.html`, `about.html`, `services.html`, `gallery.html`, `shop.html`, `contact.html`, `careers.html`, `privacy.html`, `terms.html`):**
     - Verify zero broken images/links, responsive drawers/menus, category filters, and cart drawer add/increment/decrement/remove persistence.
  2. **Forms Verification (`#suite-contact-form`, `#contact-page-form`, `#career-application-form`):**
     - Submit valid test inquiries (remembering Defect #1 preview-origin constraint if tested directly on `.vercel.app` Preview URL without updating `api/contact.js`).
     - Test forced backend error (e.g., invalid email/400 or missing env/503 or `403`): verify inline error banner renders and **all typed form inputs remain preserved** on screen.
     - Verify careers form clarifies portfolio/resume URL usage and does not pretend to upload files.
  3. **Checkout & Order Confirmation (`shop.html`):**
     - Complete Test-Mode checkout (`ACT-03`) in live browser; verify loading state, Stripe redirect, `order=success` modal showing real `ODH-...` order ID, masked email, and cleared cart badge.
  4. **Merchant Dashboard (`admin.html`):**
     - Test invalid PIN (`401` error + attempt countdown); log in with staging `ADMIN_PIN`.
     - Verify test order appears with notification outbox status badges, update `fulfillment_status` + `carrier` + `tracking_number`, reload page, and confirm persistence from Supabase.
     - Test manual `Resend Receipt` action (`PUT /api/orders`) and product Create / Edit (including `stock = 0`) / Delete sync across page reload and storefront `shop.html`.
     - Note Defect #3: Confirm Settings tab PIN/Stripe fields are treated as legacy client placeholders and **not** relied upon to configure Vercel server credentials.
- **Expected Results:**
  - Zero uncaught browser console errors on happy-path flows.
  - All backend calls use real `/api/*` endpoints; missing credentials or server rejections produce honest error messages without simulated success.
- **Evidence to Capture:**
  - Desktop & mobile browser screenshots (storefront, cart, checkout success modal, forms, admin orders/inventory tabs).
  - Browser DevTools Network HAR / response codes for `/api/products`, `/api/checkout`, `/api/verify-session`, `/api/contact`, `/api/auth`, `/api/orders`.

---

## 4. Production-Only Actions (Explicitly Held Back — Separate Sign-Off Required)

Do **not** execute any of the following until `ACT-01` through `ACT-05` all show `PASS` evidence and Shawnese grants written go-live approval:
1. Database backup snapshot of Production Supabase + running [`schema.sql`](file:///Users/macos/Downloads/offdahook/schema.sql) against Production Supabase.
2. Fixing any staging-discovered code defects (specifically `api/contact.js` Preview-origin handling if needed cleanly without altering Stripe/outbox behavior) via separate authorized commit.
3. Switching Vercel **Production** environment variables (`STOREFRONT_URL`, `STRIPE_SECRET_KEY=sk_live_...`, `STRIPE_WEBHOOK_SECRET`, Production `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`, live `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, verified `RESEND_FROM_EMAIL`, confirmed `MERCHANT_ALERT_EMAIL`/`CONTACT_ALERT_EMAIL`/`CAREER_ALERT_EMAIL`, strong `ADMIN_PIN`, `CRON_SECRET`) and redeploying Production.
4. Creating live Stripe webhook endpoint (`https://offdahook.vercel.app/api/webhook`) and live Resend webhook endpoint (`https://offdahook.vercel.app/api/resend-webhook`).
5. Publishing optional DMARC policy (`_dmarc`) after Production SPF/DKIM pass verification, followed by one controlled $1/low-value live verification order or immediate refund check if authorized by owner.
