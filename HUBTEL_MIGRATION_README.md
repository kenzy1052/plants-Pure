# Plants & Pure — Paystack → Hubtel migration (implementation guide)

Written for someone who has not done this before. Follow the steps **in order**. Every step says what to do and how to know it worked.

> ## Read this first — what is and is not finished
>
> * **Built and tested on our side:** the whole payment flow (start payment, Hubtel redirect, callback, status check, cancel, abandon, retry, background recovery) and the database changes. These were tested against a **real PostgreSQL database** with a **pretend Hubtel** (a scripted stand-in). That proves *our* rules. It does **not** prove how the real Hubtel behaves.
> * **NOT tested against real Hubtel:** nobody has yet sent a real request to Hubtel Sandbox or Production from this code. Section H (Sandbox testing) is where that happens, and you must do it before going live.
> * **Not production-ready yet — one blocker:** Hubtel's *status check* only answers requests that come from an **allow-listed static IP address**. Netlify does not give you one by default. Until that is solved (section F-3), the app cannot confirm payments on its own, and customers would be told "we can't confirm your payment yet". Do not take real payments until this is solved **and** Sandbox testing passes.
> * **Fix your secrets:** the `.env.local` file inside the project zip that was shared contains a **live Paystack secret key** (`sk_live_…`) and other secrets (Supabase service-role key, Cloudinary secret, Resend key). Treat them as exposed. **Rotate every one** (create new keys in each dashboard, put the new ones in Netlify, delete the old ones). Never put `.env.local` in a zip again.

---

## The order of work (checklist)

1. [ ] **Audit open Paystack payments** (section D-1) — before changing anything.
2. [ ] **Run the database migration** in Supabase (D-2).
3. [ ] **Copy the new/changed files** over the project (A, B).
4. [ ] **Delete the old files** (B-2).
5. [ ] **Set the environment variables on Netlify** (F-1), including the *Functions* scope.
6. [ ] **Solve the static IP** and give it to Hubtel (F-3).
7. [ ] **Test in Hubtel Sandbox** (H) and complete Hubtel UAT (K).
8. [ ] **Go live** (I).

---

## A. Files to replace (these already exist in your project)

Copy these from the patch zip over the same paths in your project:

| Area | Files |
|---|---|
| Payment code (live app) | `src/lib/server/payments.server.ts`, `src/lib/checkout.functions.ts`, `src/lib/schemas.ts` |
| Pages | `src/routes/checkout.callback.tsx` (rewritten status page), `src/routes/checkout.index.tsx`, `src/routes/product.$slug.tsx` |
| Generated route list | `src/routeTree.gen.ts` (regenerated: adds 3 routes, removes the Paystack one) |
| Config | `.env.example`, `tsconfig.json`, `scripts/check-env.mjs`, `scripts/smoke.mjs` |
| Old Next.js leftovers (kept only for reference, never run) | `src/app/page.tsx`, `src/app/api/health/route.ts`, `src/lib/api/logger.ts`, `src/lib/api/request.ts`, `src/lib/env/server.ts`, `src/lib/money.ts`, `src/lib/supabase-config.ts`, `src/lib/supabase/admin.ts` |
| Tests | `src/test/pricing.test.ts`, `tests/db/{app-contract,helpers,payments}.test.ts`, `tests/unit/{core,helpers,integrations}.test.ts` |
| Docs | `AGENTS.md`, `TODO.md`, `docs/{ARCHITECTURE,COSTS,DATABASE,DECISIONS,ENVIRONMENT,INTEGRATIONS}.md` |

## B. New files, and files to delete

### B-1. New files (just add them)

* `supabase/migrations/20261206010000_hubtel_payments.sql` — the database migration
* `supabase/rollback/20261206010000_hubtel_payments.down.sql` — the undo script (see D-4)
* `src/lib/payment-state.ts` — customer wording + the limited-time "checking" logic (browser-safe)
* `src/lib/server/hubtel.server.ts` — talks to Hubtel (start payment, check status, read callbacks)
* `src/lib/server/hubtel-transport.server.ts` — sends requests, optionally through a static-IP proxy
* `src/lib/server/payment-lifecycle.server.ts` — the rules: verify, apply, retry, recover
* `src/routes/api/public/webhooks/hubtel/$token.ts` — where Hubtel's callback arrives
* `src/routes/api/public/payments/reconcile.ts` — the recovery endpoint
* `src/routes/hubtel/certification/orders/$reference.ts` — Sandbox-only integration check (off by default)
* `netlify/functions/reconcile-hubtel-payments.mts` — Netlify scheduled function, runs every minute
* `src/test/{payment-state,hubtel,hubtel-transport}.test.ts`, `tests/db/hubtel-lifecycle.test.ts` — tests
* `scripts/hubtel/` — `check-status.mjs`, `simulate-callback.mjs`, `export-uat-samples.mjs` (+ `_common.mjs`)
* `HUBTEL_MIGRATION_README.md` (this file) and `docs/hubtel/` — lifecycle, UAT guide, testing report, static-IP help, integration-flow PDF

### B-2. Files to DELETE from your project (a zip cannot delete files, so do this by hand)

```
src/app/api/payments/initialize/route.ts
src/app/api/payments/status/route.ts
src/app/api/webhooks/paystack/route.ts
src/app/checkout/callback/page.tsx
src/app/checkout/callback/status-view.tsx
src/app/checkout/checkout-client.tsx
src/app/checkout/page.tsx
src/lib/payments/db-errors.ts
src/lib/payments/service.ts
src/lib/payments/status.ts
src/lib/paystack.ts
src/routes/api/public/webhooks/paystack.ts
tests/unit/payments.test.ts
```

Empty folders left behind (`src/app/checkout`, `src/app/api/payments`, `src/app/api/webhooks`, `src/lib/payments`) can be removed too. All of these were dead code or Paystack-only; the live app does not import them.

Then check nothing is left (run in the project folder):

```bash
grep -rli paystack . --exclude-dir=node_modules --exclude-dir=.git
```

The only hits that should remain are **history on purpose**: old SQL files in `supabase/`, old phase reports in `docs/`, notes explaining the migration, and tests that check old Paystack payments are still readable. Your own `.env.local` will also show up — see the warning at the top.

## C. Dependencies

**None to add, none to remove.** `package.json` and the lock files are not touched. The Hubtel code uses only what Node already has. (The database tests need the `pg` package; it is only for running tests on your computer and is not part of this change — install it with `npm install --no-save pg` if you want to run them.)

## D. Supabase: audit, migration, undo

### D-1. Before anything: check your open Paystack payments

Your live data had payments stuck in `pending` from the Paystack era. Look at them first, so nobody who really paid is lost. In the Supabase **SQL Editor**:

```sql
select o.order_number, p.reference, p.status, p.amount_minor / 100.0 as amount_ghs, p.created_at
from public.payments p
join public.orders o on o.id = p.order_id
where p.provider = 'paystack' and p.status in ('initiated', 'pending')
order by p.created_at;
```

Compare each reference with the **Paystack dashboard** (Transactions). For each one that Paystack shows as *successful*, handle it by hand (mark the order paid through your admin process or contact the customer). The Hubtel code **cannot** check Paystack payments, by design — and it never sends Paystack references to Hubtel. Old rows stay untouched; they are only closed if the same customer retries.

### D-2. Run the migration

1. Supabase dashboard → **SQL Editor** → **New query**.
2. Paste the whole of `supabase/migrations/20261206010000_hubtel_payments.sql`, press **Run**.
3. It is safe to run twice (it checks before changing anything). It keeps every existing order and payment.

What it does, in plain words: allows `hubtel` as a payment provider (the old rule only allowed `paystack`), adds the new status `expired`, adds columns that remember checks and callbacks, replaces three payment functions with safer ones (a payment can never move backwards, a paid payment is never overwritten), and removes permission for the public/anonymous keys to run payment functions.

**How you know it worked:** run `select provider, status, count(*) from public.payments group by 1, 2;` — your old Paystack rows are still there with the same statuses.

### D-3. Row Level Security

Unchanged and still on. Only the server (service-role key) can run the payment functions. Never put the service-role key in browser code.

### D-4. Undo (you almost certainly do NOT need this)

> **Which SQL file do I run?** Run `20261206010000_hubtel_payments.sql` (D-2). **Do not run** the `.down.sql` file unless you want to give up on Hubtel. If you ran it by mistake, just run the migration file again. That is safe, and your orders and payments are kept.

`supabase/rollback/20261206010000_hubtel_payments.down.sql` restores the three original function bodies. Only use it if you have **no** Hubtel payments yet (Hubtel rows would break the old rules). Back up first (Supabase → Database → Backups).

## E. Hubtel account setup (plain version)

**Two words first.**
* **Sandbox** = Hubtel's *practice mode*. The payments are fake. No real money moves. You test here first.
* **Production** = the *real* thing. Customers pay real money.

**What you need from your Hubtel account.** You are the developer, so you can get these yourself. If you cannot find one, ask your Hubtel contact (your Retail Support Executive).

| You need | It goes into this setting |
|---|---|
| API ID | `HUBTEL_API_ID` |
| API Key | `HUBTEL_API_KEY` |
| Collection Account Number (a number, for example 11684) | `HUBTEL_COLLECTION_ACCOUNT` |

The practice mode and the real mode have **different keys**. Start with the practice (Sandbox) keys. If you only have real keys, ask Hubtel for Sandbox access.

**Make two secret passwords of your own.** Hubtel never sees these. Run each line once. You get a long random text each time. Copy each result.

```bash
openssl rand -hex 32     # use this result for HUBTEL_CALLBACK_SECRET
openssl rand -hex 32     # use this result for PAYMENT_RECONCILE_SECRET
```

**Also needed:** `APP_URL`. This is your website address, like `https://your-site.com` (no `/` at the end). It must start with `https`.

## F. Netlify

### F-1. Put the settings in Netlify (do this once)

1. Open Netlify. Go to **Site configuration, then Environment variables**.
2. Add these settings one by one. For each one, tick **all** the boxes for where it is used. Make sure **Functions** is ticked.

| Setting | What to put |
|---|---|
| `HUBTEL_ENV` | `sandbox` (change to `production` only when you go live) |
| `HUBTEL_API_ID` | your API ID |
| `HUBTEL_API_KEY` | your API Key |
| `HUBTEL_COLLECTION_ACCOUNT` | your Collection Account Number |
| `HUBTEL_CALLBACK_SECRET` | the first random text (at least 32 characters) |
| `PAYMENT_RECONCILE_SECRET` | the second random text (at least 24 characters) |
| `APP_URL` | your website address |

3. After you save, **deploy the site again**. Netlify only reads the settings when it deploys.

Never start a setting name with `VITE_` or `NEXT_PUBLIC_`. That would show it to everyone in the browser.

Other settings exist (a proxy, callback address checks, a Sandbox test route). You do **not** need them to start. They are listed in `.env.example` for later.

### F-2. The automatic check that runs every minute

The file `netlify/functions/reconcile-hubtel-payments.mts` runs every minute. It checks payments whose confirmation never arrived. This is what stops customers from being stuck on "Processing payment".

* It only runs on your **live (published) site**, not on preview deploys.
* It needs `APP_URL` and `PAYMENT_RECONCILE_SECRET` with **Functions** ticked.
* **Not tested on a real Netlify yet.** To check it, open Netlify, go to **Logs, then Functions**, and look for `payments.reconcile_job`.

### F-3. The fixed internet address problem (read this, but do it later)

Hubtel only answers the "did this customer pay?" question for a server with a **fixed internet address** (a static IP) that you gave them in advance. Netlify does not give you a fixed address.

* **While you are only testing,** you can leave this for later.
* **Before real customers pay,** it must be solved. Otherwise the app cannot confirm payments by itself.

Three ways to solve it (pick one later):
1. Ask Netlify whether your plan can have a static IP (they call it "Private Connectivity").
2. Pay for a small "static IP proxy" service. They give you a fixed address and a proxy link. Put the link in `HUBTEL_HTTP_PROXY_URL`. This is the easiest. See `docs/hubtel/static-ip-proxy/README.md`.
   **Update:** the final design is our own TLS forward proxy on a VPS, used only for the status check: `docs/hubtel/static-ip-proxy/README.md` is the canonical guide (the `http://` form below is now only valid for localhost).
3. Rent a small server with a fixed address and run the nginx file in `docs/hubtel/static-ip-proxy/`.

Then send the fixed address to Hubtel and ask them to allow it. Also ask them: "Does the *start payment* call also need the allowed address?" (Their documents do not say.)

## G. Testing on your own computer

```bash
npm install
cp .env.example .env.local     # fill in SANDBOX values only, never real ones
npm run dev
npm test
```

You can only **start** a payment on your computer if `APP_URL` is a public `https` address (for example a Netlify preview). Without that, you can still:
* run `npm test`;
* send a fake "callback" to your local app: `node scripts/hubtel/simulate-callback.mjs PP1H... --code 2001`. This is only a simulation. The app still asks Hubtel before it changes anything.

## H. Testing in Hubtel Sandbox (practice mode)

Do this before going live. Nobody has tested this code with the real Hubtel yet, so expect to fix small things here.

1. In Netlify, set `HUBTEL_ENV` to `sandbox` and use your Sandbox keys. Deploy again.
2. Make a test order on your site and pay with Hubtel's test details. Hubtel's testing page lists special test phone numbers (for example, one that never answers).
3. Try each case in `docs/hubtel/UAT_GUIDE.md`: success, cancel, close the page, and no confirmation.
4. **Known doubt:** for Sandbox, the app builds Hubtel's start-payment address from Hubtel's naming rule (`https://developers.hubtel.com/sandbox/v1/payproxyapi/items/initiate`). We did not confirm this exact address. If Hubtel gives you a different one, put it in the setting `HUBTEL_CHECKOUT_BASE_URL`.
5. Save proof for Hubtel with `scripts/hubtel/check-status.mjs --save` and `scripts/hubtel/export-uat-samples.mjs`.

## I. Going live (real money)

Only do this after Sandbox works and Hubtel says you can go live.

1. Solve the fixed internet address (F-3) and ask Hubtel to allow it for **production**.
2. In Netlify: set `HUBTEL_ENV` to `production` and use your **real** API ID, API Key and Collection Account Number. Deploy again.
3. Make one small real payment yourself. Check the order becomes **paid**.

## J. How payments recover (what customers and you will see)

The detailed rules are in `docs/hubtel/PAYMENT_LIFECYCLE.md`. In short:

* The status page checks for **at most about 3 minutes** and then **stops**, showing a clear message and a "Check again" button. It never spins forever.
* Hubtel's callback and the customer returning are only **hints**. Only Hubtel's status check saying **Paid** marks an order paid.
* If Hubtel says **Unpaid** we do **not** call it failed just because time passed. It becomes *failed* only if Hubtel's callback said so, *cancelled* only if the customer came back through the cancel link, and *expired* only after our own **30-minute payment window**. Otherwise it stays *pending*.
* The background job keeps checking (first look 5 minutes after the payment started; open payments until resolved; closed-but-unpaid ones for 3 days), so a customer who closed the browser, or whose callback got lost, is still settled.
* A late **Paid** always wins, even after "cancelled/failed/expired" — the money was taken.
* **Try again** starts a new payment for the **same order** (no duplicate orders). It is refused if an earlier attempt turns out to be paid, so nobody is charged twice.

## K. Hubtel UAT

Hubtel asks for: a meeting, **sample callbacks** for each API, a **sample status-check response**, the live app link, and the **integration-flow document**. Use:

* `docs/hubtel/Plants-and-Pure-Hubtel-Integration-Flow.pdf` — the flow document
* `docs/hubtel/UAT_GUIDE.md` — how to demo each case and collect real samples
* `scripts/hubtel/export-uat-samples.mjs` — pulls **real** callbacks/status answers (personal data masked) after your Sandbox runs

Examples inside our documents are marked **ILLUSTRATIVE**; only the exported files are real.

## L. Troubleshooting

| What you see | Likely cause | What to do |
|---|---|---|
| "Online payment isn't available right now" at checkout | A required variable is missing | Check Netlify variables; the server log names the missing one (never its value) |
| Hubtel page does not open / start fails | Wrong keys, wrong environment, or Sandbox address differs | Check `HUBTEL_ENV`, keys; try `HUBTEL_CHECKOUT_BASE_URL` |
| Status page says "We can't confirm your payment yet" | Hubtel status check blocked (403/401) | Static IP not allow-listed / proxy wrong. Run `check-status.mjs` |
| Customer paid but order not paid | Callback lost **and** status check blocked | Fix the IP; the background job then settles it. Check Hubtel's own dashboard meanwhile |
| Background job never logs | Not the production deploy, or variables lack Functions scope | Netlify → Logs → Functions; fix scope; redeploy |
| `check-status.mjs` → 404 | Reference or collection number wrong | Check both |
| Migration error "violates check constraint" | Old rows break a new rule | Do not force it; send the error text to your developer |

Anything you cannot solve: collect the **order number**, the **reference** (starts with `PP`), the time, and the Netlify function logs.
