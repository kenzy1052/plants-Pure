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

### D-4. Undo

`supabase/rollback/20261206010000_hubtel_payments.down.sql` restores the three original function bodies. Only use it if you have **no** Hubtel payments yet (Hubtel rows would break the old rules). Back up first (Supabase → Database → Backups).

## E. Hubtel account setup

You need these from Hubtel (ask your **Hubtel Retail Support Executive** if you cannot find them):

| What | Where / how | Goes into |
|---|---|---|
| **API ID** and **API Key** | Hubtel dashboard → Developer / API keys. Sandbox and production keys are different. | `HUBTEL_API_ID`, `HUBTEL_API_KEY` |
| **Collection (POS) Account Number** (a number such as 11684) | Hubtel dashboard → your merchant account / POS details | `HUBTEL_COLLECTION_ACCOUNT` |
| **Sandbox access** | Request it from Hubtel (they run UAT with you) | — |
| **Your static IP(s) allow-listed** | You give Hubtel the IP(s) (max 4); see F-3 | — |

You also create two secrets of your own (Hubtel never sees them):

```bash
openssl rand -hex 32     # → HUBTEL_CALLBACK_SECRET   (protects the callback address)
openssl rand -hex 32     # → PAYMENT_RECONCILE_SECRET (lets the scheduled job call the app)
```

*Details above come from Hubtel's developer documentation (developers.hubtel.com), read on 27 Nov 2026. Hubtel can change things: re-check the pages "Online Checkout", "Networking", "Callbacks", "Testing" before go-live.*

## F. Netlify

### F-1. Environment variables

Netlify → **Site configuration → Environment variables**. Add every variable from `.env.example`'s Hubtel block. Tick **all scopes including Functions** (the scheduled job needs `APP_URL` and `PAYMENT_RECONCILE_SECRET`).

| Variable | Required | Notes |
|---|---|---|
| `HUBTEL_ENV` | yes | `sandbox` first, `production` only at go-live |
| `HUBTEL_API_ID`, `HUBTEL_API_KEY`, `HUBTEL_COLLECTION_ACCOUNT` | yes | from Hubtel (section E) |
| `HUBTEL_CALLBACK_SECRET` | yes | at least 32 characters, yours |
| `PAYMENT_RECONCILE_SECRET` | yes | at least 24 characters, yours |
| `APP_URL` | yes | `https://your-live-domain`, no trailing slash |
| `HUBTEL_HTTP_PROXY_URL` | for static IP | `http://user:pass@host:port` (F-3, option 2) |
| `HUBTEL_CHECKOUT_BASE_URL`, `HUBTEL_STATUS_BASE_URL` | rare | point at your own reverse proxy (F-3, option 3) |
| `HUBTEL_CALLBACK_IPS`, `HUBTEL_ENFORCE_CALLBACK_IP` | optional | refuse callbacks not from Hubtel's documented address `108.129.40.25` |
| `HUBTEL_CERTIFICATION_ROUTE` | Sandbox only | `true` turns on the Sandbox integration-check route. **Never in production.** |

None of these may start with `VITE_` or `NEXT_PUBLIC_` (that would put them in the browser). The app refuses to start a payment if a required one is missing and names which.

After changing variables, **trigger a new deploy** (variables are read at build/deploy time).

### F-2. Scheduled recovery function

`netlify/functions/reconcile-hubtel-payments.mts` runs **every minute** and asks the app to check payments whose callback never came. Facts to know:

* Netlify runs scheduled functions **only on the published production deploy**, not on deploy previews or branch deploys. So recovery only runs on the live site.
* It needs `APP_URL` and `PAYMENT_RECONCILE_SECRET` with the **Functions** scope.
* Netlify functions have a short time limit (10 s by default). The recovery endpoint checks at most 10 payments per run, each limited to 6 s, so it stays in budget; if your plan allows, raise the function timeout.
* **Not yet tested on a real Netlify deploy** — verify it in the Netlify dashboard → **Logs → Functions** (look for `payments.reconcile_job`).
* Alternatives if you prefer: any external cron service calling `POST /api/public/payments/reconcile` with header `Authorization: Bearer <PAYMENT_RECONCILE_SECRET>`, or Supabase `pg_cron` + `pg_net`.

### F-3. The static IP problem (the one real blocker)

Hubtel's status-check API only answers from an IP address you gave them, and Netlify's servers do not have a fixed one. Pick one option:

1. **Netlify with a static outbound IP** — Netlify offers this on some Enterprise plans ("Private Connectivity"). Ask Netlify sales whether your plan and region qualify. We have not confirmed pricing or availability.
2. **A static-IP forward proxy service** (QuotaGuard-style): you pay a small monthly fee, they give you a proxy address and 1–2 fixed IPs. Put the proxy address in `HUBTEL_HTTP_PROXY_URL` and give the IPs to Hubtel. The app already supports this (it tunnels with HTTP CONNECT, TLS stays end-to-end to Hubtel). See `docs/hubtel/static-ip-proxy/README.md`.
3. **Your own small server (VPS) with a fixed IP** running a reverse proxy (an nginx file is in `docs/hubtel/static-ip-proxy/`). Set `HUBTEL_CHECKOUT_BASE_URL` / `HUBTEL_STATUS_BASE_URL` to it. You must secure it yourself.

Then email your Hubtel Retail Support Executive with the IP(s) and ask them to allow-list them. **Ask them one more thing we could not find in the docs:** does the *start payment* call (`payproxyapi.hubtel.com/items/initiate`) also require an allow-listed IP? The proxy covers both, so it works either way.

Test it: from a machine that goes out through that IP/proxy run `node scripts/hubtel/check-status.mjs <a real reference>`. A **403** means the IP is not allow-listed yet.

## G. Testing on your own computer

```bash
npm install                      # as you do today
cp .env.example .env.local       # fill in SANDBOX values (never production)
npm run dev
npm test                         # unit tests (123 new ones for payments)
```

You can **start** a payment locally only if `APP_URL` is a public https address Hubtel can reach (use a tunnelling tool, or test on a Netlify deploy preview). Without that you can still:

* run `npm test`;
* run the database tests (`TEST_DATABASE_URL=postgres://… npx vitest run tests/db`, needs `pg`);
* simulate a callback to your local app: `node scripts/hubtel/simulate-callback.mjs PP1H… --code 2001` (clearly a **simulation**; the app still asks Hubtel before changing anything).

## H. Testing in Hubtel Sandbox (required before go-live)

1. Set `HUBTEL_ENV=sandbox` + sandbox keys on a Netlify deploy (or the live site while closed to customers). Optionally set `HUBTEL_CERTIFICATION_ROUTE=true`.
2. **Unverified detail:** for Sandbox the app builds the start-payment address `https://developers.hubtel.com/sandbox/v1/payproxyapi/items/initiate` from Hubtel's documented naming rule. The rule is documented; this exact address was **not** confirmed. If Hubtel gives you a different one, set `HUBTEL_CHECKOUT_BASE_URL`.
3. Go through each scenario in `docs/hubtel/UAT_GUIDE.md` (success, cancel, abandoned, callback never arrives, failure…). Hubtel's testing page lists special test phone numbers (for example one that never answers, one that loses the callback).
4. Collect evidence with `scripts/hubtel/check-status.mjs --save` and `scripts/hubtel/export-uat-samples.mjs`.

## I. Going to production

1. Sandbox passes; Hubtel confirms go-live; static IP allow-listed for **production**.
2. Netlify variables: `HUBTEL_ENV=production`, production API ID/Key/Collection Account. Remove `HUBTEL_CERTIFICATION_ROUTE`.
3. Build for Netlify. If your site builds with the Netlify preset automatically, nothing else is needed (we verified `NETLIFY=true vite build` selects it). We deliberately did **not** add a `netlify.toml`, so your dashboard settings stay in charge.
4. Make one small real payment yourself, check the order turned **paid** and the receipt arrived.
5. Watch **Logs → Functions** for the first day.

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
