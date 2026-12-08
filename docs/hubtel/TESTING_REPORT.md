# Testing report — Hubtel payment migration (honest version)

**Short version.** Our own rules were tested thoroughly against a **real PostgreSQL database** with a **scripted pretend Hubtel**. **Nothing has been tested against the real Hubtel** (Sandbox or Production), on a real Netlify deploy, or through a real static-IP proxy. Those are listed as *Needs Sandbox* below. This report separates the two kinds of evidence on purpose.

## 1. What was executed, and the numbers

| Suite | Result | What it covers | Run by |
|---|---|---|---|
| Database + lifecycle (`tests/db`, real Postgres 16) | **230 passed, 1 failed** | 45 original payment tests, 53 new lifecycle tests (S1–S23 below), security (anon/authenticated cannot run payment functions), app↔database contract. The 1 failure is the `catalogue` "rollback" test, which **already failed before our changes** and is unrelated | re-run in final verification (session 4) |
| Payments unit tests (`src/test`, normal `npm test`) | **123 passed** | `payment-state` 38, `hubtel` 70, `hubtel-transport` 15 | session 4 |
| Whole `npm test` (`src/test`, all files) | 191 passed, 1 failed (192) | The 1 failure is `vision-mission-values` (an accordion test). **It fails identically on the untouched original project**, so it is not ours | session 4 |
| Legacy unit tests (`tests/unit`) | 78 passed, 2 failed | The 2 failures (`cn`, `fromMinorUnits`) **pre-date** this work. 26 fewer tests than before only because the Paystack-signature tests were deleted with Paystack | session 4 |
| `tsc` type check | 23 errors, **none new** | All 23 are in `RecipesShowcase.tsx` (pre-existing) | session 4 |
| `vite build` and `NETLIFY=true vite build` | both passed; `src/routeTree.gen.ts` came out **byte-identical** to the shipped one; the Netlify build produced `.netlify/functions-internal/server` | Built with 1×1 placeholder images standing in for ~27 images missing from the shared zip; placeholders are **not** shipped | session 4 |
| Client bundle scan (`.output/public`, 131 files) | clean | No `HUBTEL_API_KEY`, `HUBTEL_API_ID`, callback/reconcile secrets, `payproxyapi`, `api-txnstatus`, `Basic `, `sk_live`, `sk_test`; none of the secret values from the owner's `.env.local` appear. (Only values that are meant to be public appear: Supabase anon key, store name, Cloudinary upload preset.) | session 4 |
| `scripts/smoke.mjs` against the running **dev server** (`vite dev`, dummy settings) | Our 4 payment checks **pass**: callback with a bad token → 401; callback with no reference → 200 ignored; reconcile without the secret → refused; status page renders | The other 8 checks in that script are original Next.js-era checks (health route, security headers, sign-in redirect, upload signing). They fail because the live TanStack app has no such routes. **They are pre-existing and unrelated to payments; we left them alone.** Note: this was the dev server, not the built output (the build targets Netlify/Cloudflare and does not run under plain Node) | session 4 |
| `scripts/hubtel/*` | executed against **local pretend servers** (status 200 / 403 / bad reference; callback simulation; export with masking; secret never printed) | helper scripts | session 3 (not re-run in session 4) |

**Our own mistake found in session 4:** the Hubtel bad-token check in `scripts/smoke.mjs` (written earlier, never run until now) sent an empty `{}` body and expected 401. The real route ignores a body with no payment reference (the secret token is tied to the reference), so the check failed. The app is right and the check was wrong. It now sends a realistic body (ILLUSTRATIVE shape, non-existent reference) and gets 401, plus a second check that an empty body is ignored harmlessly.

### Mutation checks (do the tests actually catch mistakes?)
* Making "Unpaid" default to *failed* → **9 tests failed** (good).
* Removing the database's "never go backwards" guard → test **S21** failed (good).
* Misspelling an RPC argument → the contract test failed (good).

### Real bugs the tests found (and we fixed)
1. A "paid" callback that Hubtel did not confirm was marked *processed*, so a retry was ignored → now marked for a re-check in 30 s.
2. The original database function let a late "pending" overwrite *cancelled/review* → fixed in the migration.
3. **Static-IP proxy bug (our mistake in the earlier patch):** `hubtel-transport.server.ts` passed `agent:false` with a custom connection, which makes Node ignore the connection, so the "proxy" path silently connected **directly** to Hubtel and bypassed the proxy. The first transport test failed (`ENOTFOUND`), exposing it. Fixed; 15 transport tests pass. Still never run through a real proxy to real Hubtel.

## 2. The 23 scenarios

"Simulated" = executed against real Postgres + pretend Hubtel (proves our logic). "Needs Sandbox" = only real Hubtel can prove Hubtel's own behaviour.

| # | Scenario | Test (in `tests/db/hubtel-lifecycle.test.ts`) | Our logic | Needs real Hubtel Sandbox |
|---|---|---|---|---|
| S1 | Mobile Money success | "S1 Mobile Money…" | Simulated ✔ | Real MoMo flow, real callback shape |
| S2 | Card success | "S2 bank card…" | Simulated ✔ | Real card flow, real channel names |
| S3 | Failed payment | "S3 failed payment" | Simulated ✔ | Real code `2001` callbacks |
| S4 | Insufficient funds | "S4 insufficient funds" | Simulated ✔ | Same |
| S5 | Customer cancels | "S5 customer cancels…" | Simulated ✔ (first check → cancelled, spinner ends) | That Hubtel really sends the customer to our cancel link |
| S6 | Customer declines on phone | "S6 customer declines…" | Simulated ✔ | Real decline callback |
| S7 | Payment window ends, still Unpaid | "S7 payment window ends…" | Simulated ✔ → expired | — |
| S8/S9 | Customer starts then abandons / closes browser | "S8/S9 …" | Simulated ✔ (job closes as expired) | Job running on real Netlify |
| S10 | Returns without finishing | "S10 customer returns…" | Simulated ✔ stays *pending* | — |
| S11 | Callback delayed | "S11 callback delayed…" | Simulated ✔ | — |
| S12 | Callback never arrives | "S12 callback NEVER arrives…" | Simulated ✔ | Hubtel "lost callback" test number; Netlify scheduler |
| S13 | Pending across many checks | "S13 payment remains pending…" | Simulated ✔ | — |
| S14 | Unpaid first, Paid later | "S14 Unpaid at first…" | Simulated ✔ | — |
| S15 | Duplicate callback | "S15 duplicate callback…" | Simulated ✔ | — |
| S16 | Invalid callbacks | "S16 invalid callbacks…" | Simulated ✔ | — |
| S17 | Amount mismatch → review | "S17 amount mismatch…" | Simulated ✔ | — |
| S18 | Reference mismatch | "S18 reference mismatch…" | Simulated ✔ | — |
| S19 | Checkout created once | "S19 creates the Hubtel checkout once…" | Simulated ✔ | Real duplicate-reference response |
| S20 | Success then late failure | "S20 success followed by…" | Simulated ✔ | — |
| S21 | Cancelled then delayed callback | "S21 cancelled, then…" | Simulated ✔ | — |
| S22 | Two attempts both paid → duplicate flagged | "S22 two attempts…" | Simulated ✔ | — |
| S23 | Retry after cancel / failure | "S23 retry after cancel", "S23 retry after failure" | Simulated ✔ (same order, new reference) | Real second charge session |

Additional tests (no S-number): amount always from the database not the browser; start failure/timeout closes the attempt; non-hubtel.com checkout address refused; fail-closed when not configured; a browser saying "paid" proves nothing; cancel link alone is not proof; cancel + Hubtel unreachable → "confirming" then resolves; retry blocked while an earlier attempt can't be verified; late payment on expired attempt honoured; half-created payment closed; background runs never double-check (leasing); verification trouble reported (403/401/500/timeout/garbage/unknown status); throttling; callback while Hubtel unreachable; IP enforcement; review never slides back; old Paystack rows stay readable and are never sent to Hubtel; public status carries no personal data; Sandbox integration-check route.

## 3. What is NOT proven (needs Sandbox / production setup)
* Real requests to Hubtel's initiate and status-check endpoints with real keys.
* The Sandbox initiate address (`…/sandbox/v1/payproxyapi/items/initiate`) — **derived from Hubtel's naming rule, not confirmed**.
* Real callback bodies (our parser follows Hubtel's documented field names; real ones may differ in small ways).
* Whether Hubtel enforces the IP allow-list on *initiate* as well as on status check.
* The static-IP route: Netlify static IP / proxy / own server, end to end.
* The Netlify scheduled function actually firing every minute, and function timeouts on your plan.
* Browser-level behaviour on real phones (the status page logic is unit-tested; visual/UX checking is part of UAT).
* Hubtel fees (not documented in what we read; none assumed).

## 4. Reproduce
```bash
npm test                                             # 123 new unit tests + the app's existing ones
TEST_DATABASE_URL=postgres://… npx vitest run tests/db   # needs a throw-away Postgres and the `pg` package
```
