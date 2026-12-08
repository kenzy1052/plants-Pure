# Integrations — behaviour and verification status

"Verified" = proven by an automated test in this repo. **"Unverified (blocked)"** = the code exists and is unit-tested against mocks, but it has never talked to the real service because this build environment cannot reach those hosts (the sandbox proxy returns 403 for them) and some credentials are placeholders. Nothing below is claimed as live-working.

| Integration | Implemented | Verified here | Unverified — exact blocker |
|---|---|---|---|
| **Supabase Postgres schema, RLS, state machine** | 5 migrations, 22 functions, 12 tables | ✔ 100 DB tests on a scratch Postgres 16 loaded from the real schema dump | Not applied to the live project (needs your approval and a backup first) |
| **Supabase Auth** | sign-up, sign-in, sign-out, e-mail confirmation, password reset, session refresh in `proxy.ts`, profile trigger | ✔ profile trigger + role-escalation tests in SQL; ✔ route/redirect behaviour via smoke test | End-to-end e-mail flow needs the live project + dashboard settings in `docs/ENVIRONMENT.md` |
| **Hubtel** (replaced Paystack, Dec 2026) | Online Checkout (hosted redirect, Mobile Money + card), status check, callbacks as hints, bounded payment page, scheduled recovery, safe retry for the same order | ✔ unit tests with a fake HTTP layer (request shape, error mapping, decision table, local CONNECT-proxy tunnel); ✔ 53 lifecycle tests on real Postgres with a *simulated* Hubtel | Everything that needs the real Hubtel: Sandbox initiate (the sandbox checkout URL is derived from Hubtel's URL rule, not confirmed), real callbacks and status responses, the static-IP allow-list, Netlify scheduled function. See `docs/hubtel/TESTING_REPORT.md` |
| **Cloudinary** | signed uploads (folder allow-list, formats, `unconfirmed` tag), server-side verify, size/format enforcement, delete, orphan script | ✔ signature algorithm, allow-list and rejection paths (mocked) | A real upload: `api.cloudinary.com` unreachable from the sandbox |
| **Resend** | send-once confirmation e-mail, sandbox/live/off, idempotency key, escaped templates | ✔ mocked: sandbox redirect, off, failure handling, escaping | A real send: host unreachable; the sender domain is not verified (not published; account-owner task) |

## Hubtel

Official documentation: https://developers.hubtel.com/docs/api-documentation/payment-apis/online-checkout (re-check before go-live).

- **Hosted checkout:** `POST {checkout}/items/initiate` returns `checkoutUrl`; the customer pays on Hubtel's page (Mobile Money or card). Card and wallet details never touch our server or JavaScript.
- **Reference (`clientReference`):** `PP<order number>H<12 hex>` (letters and digits, at most 32 characters; unique in the database). Old `PP-<n>-<hex>` references from the Paystack era stay readable.
- **Status check:** `GET {status}/transactions/{collection account}/status?clientReference=…` answers only `Paid`, `Unpaid` or `Refunded`. In production it only answers allow-listed static IPv4 addresses. This is the ONLY thing that can mark a payment paid.
- **Callback:** Hubtel POSTs to `/api/public/webhooks/hubtel/<token>` (token = HMAC of the reference; Hubtel's callback has no signature). The body is a hint: `0000` paid, `2001` failed (also covers expiry), `0005` unknown. We always follow up with a status check.
- **What "Unpaid" means:** failed only if the callback said `2001`; cancelled only if the customer came back through the cancel link; expired only after OUR 30-minute window; otherwise it stays pending. If Hubtel cannot be reached nothing is guessed.
- **No customer is left on a spinner:** the payment page polls at most 3 minutes / 40 requests, then shows plain wording and a "Check again" button; a Netlify scheduled function (`netlify/functions/reconcile-hubtel-payments.mts`, every minute) keeps checking open payments for up to 72 hours.
- **Retry:** a failed/cancelled/expired payment can be retried for the SAME order (no duplicate order); earlier attempts are checked first so a customer is never charged twice by us.
- **Go-live gate:** do not use `HUBTEL_ENV=production` until the Sandbox tests pass, Hubtel has approved go-live and the static IP is allow-listed. The app logs a warning when `HUBTEL_ENV=sandbox` runs with `NODE_ENV=production`.

## Cloudinary

- Public ids must match `plants-and-pure/{products|categories|site}/…` (also enforced by a database CHECK on `product_images`).
- Flow: admin calls `POST /api/uploads/sign` → browser uploads directly to Cloudinary with the signed params → `POST /api/uploads/confirm` asks Cloudinary for the real format/size, **deletes** the file if it is not JPG/PNG/WebP ≤ 5 MB, otherwise inserts into `product_images` and removes the `unconfirmed` tag.
- **Orphans:** uploads never confirmed keep the `unconfirmed` tag. `node --env-file=.env.local scripts/cloudinary-orphans.mjs` lists those older than 24 h (dry run); add `--delete` to remove them. Since Phase 4 it also checks `product_images` (needs `SUPABASE_SERVICE_ROLE_KEY`) and never deletes a file a product still uses; without database access it refuses to delete.
- Delivery: `cloudinaryUrl(publicId, "card" | "detail" | …)` builds `f_auto,q_auto` URLs. `next/image` only accepts your own cloud name.

## Resend

- `EMAIL_MODE=sandbox` (default outside production) sends **only** to `EMAIL_SANDBOX_RECIPIENT`, subject-tagged `[SANDBOX]` — real customers are never e-mailed from development.
- The order e-mail states only what the system knows (payment received, order number, items, totals). No delivery promises or product claims until the business approves wording.
- A failed send is recorded `failed` in `email_log` and does not affect the payment; it can be re-claimed later. (An automatic retry job is not built yet — Phase 6.)
- Supabase Auth e-mails (confirmation/reset) are sent by Supabase, not by this code. Configure Resend SMTP there for production.
