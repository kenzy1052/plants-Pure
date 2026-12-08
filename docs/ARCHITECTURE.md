# Architecture

```
Browser ──► Next.js (App Router)
              ├─ Server Components / route handlers  ── anon+cookie client (user's RLS) ──► Supabase Postgres
              ├─ src/lib/supabase/admin.ts (service role, server-only) ───────────────────► SECURITY DEFINER functions
              ├─ Hubtel REST (initiate / status check)  ◄── callback (token in URL, a hint only) ◄── Hubtel
              ├─ Cloudinary (signed direct upload; Admin API verify)
              └─ Resend REST (send-once e-mail)
```

## Layers (src/)

| Path | Responsibility |
|---|---|
| `app/` | pages and route handlers only; thin |
| `lib/env/` | `public.ts` (browser-safe `NEXT_PUBLIC_*`), `server.ts` (validated secrets, `server-only`) |
| `lib/supabase/` | `browser.ts`, `server.ts` (per-request, cookie session), `admin.ts` (service role), `proxy.ts` (session refresh) |
| `lib/api/` | errors (one JSON shape), request guards (same-origin, size-limited JSON + zod), rate limiter, redacting logger, auth helpers |
| *(live TanStack app)* `lib/server/hubtel.server.ts`, `hubtel-transport.server.ts`, `payment-lifecycle.server.ts`, `lib/payment-state.ts` | Hubtel client, optional static-IP proxy tunnel, verify-then-apply lifecycle, customer wording + bounded poller |
| `lib/cloudinary/` | `delivery.ts` (browser-safe URLs), `server.ts` (signing, verify, delete) |
| `lib/email/` | Resend sender (sandbox/live/off), templates, send-once order confirmation |
| `lib/constants/business.ts` | business facts with verified/unverified provenance |
| `proxy.ts` | Next 16 "proxy" (middleware): refresh session, redirect anonymous users away from `/account`, `/admin` |
| `instrumentation.ts` | validates configuration at start-up |

## Trust boundaries

1. **Browser → server:** untrusted. JSON is size-limited and zod-validated; state-changing cookie-authenticated routes require a same-origin `Origin`; the body can never carry prices, totals, fees, user ids or payment status (tested).
2. **Server → database:** the service-role client is used only after the caller is authenticated/authorised or a signature is verified. Privileged logic lives *in* the database so it is atomic and cannot be bypassed by a bug in a route.
3. **Hubtel → server:** the callback has no signature, so its address carries a per-payment token and its content is **never trusted**: the server asks Hubtel's status check and applies *that*.
4. **Browser redirect after payment:** only identifies *which* reference to look at; the page asks the server, which asks Hubtel.

## Checkout / payment flow (Hubtel)

1. `initializeCheckout` (server function, validated) → `create_checkout_order` (prices + stock + zone computed in SQL, idempotent) → `begin_payment_attempt` (unique reference `PP<order#>H<12 hex>`, 30-minute window) → Hubtel *initiate* with the **database** amount → `mark_checkout_created` → returns `checkoutUrl`. If Hubtel fails the attempt is closed (no stuck "initiated" rows).
2. Customer pays on Hubtel's hosted page → returns to `/checkout/callback?reference=…` (or `…&cancelled=1` from the cancel link).
3. **Three independent paths reach the same function** `verifyAndApplyPayment(reference)`: Hubtel's callback, the payment page (server-side, bounded polling) and the scheduled recovery job. It calls Hubtel's *status check*, then `apply_payment_result` (row-locked state machine, never moves backwards, never overwrites a paid payment) which validates amount/currency, decrements stock and marks paid, all idempotently.
4. Only a real *transition to paid* triggers the confirmation e-mail, claimed through `claim_email` so it is sent once.
5. Full detail and the state diagram: `docs/hubtel/PAYMENT_LIFECYCLE.md` (to be completed — see `_HANDOFF` notes) and `HUBTEL_MIGRATION_README.md`.

## Error handling and logging

Every route is wrapped by `route()`: known errors map to safe messages; anything else returns a generic 500 with a `requestId` and is logged with stack (dev only). Logs are single-line JSON; keys that look secret are redacted, PII keys (email, phone, name, address) are masked, and secret-shaped strings (`sk_…`, `re_…`, JWTs, Bearer tokens) are scrubbed.

## Known limits (honest list)

- Rate limiting is in-memory per server instance (a blunt instrument on serverless); Supabase Auth has its own limits. Shared limiter → Phase 9.
- No Content-Security-Policy yet (needs nonce wiring) → Phase 9. Other security headers are set.
- Refund/dispute webhooks are acknowledged and recorded but not acted on → Phase 6/7.
- The storefront pages are still the demo UI and read through the browser client with RLS.
