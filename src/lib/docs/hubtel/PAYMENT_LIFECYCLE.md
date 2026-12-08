# Payment lifecycle — how Plants & Pure handles every outcome

Plain-language rules. The code that follows these rules is in `src/lib/server/payment-lifecycle.server.ts`, the pure decision logic is in `src/lib/server/hubtel.server.ts` (`decideFromStatusCheck`), and the "never go backwards" rules are enforced inside the database (`supabase/migrations/20261206010000_hubtel_payments.sql`).

## The golden rules

1. **Only Hubtel's status check saying "Paid" can mark an order paid.** A callback, or the customer's browser coming back, is only a *hint* that makes us ask Hubtel.
2. **We never guess.** If Hubtel cannot be reached, nothing changes and the customer is told honestly ("We can't confirm your payment yet").
3. **A timer alone never fails a payment early.** Hubtel's "Unpaid" does not say why it is unpaid. We only decide *failed / cancelled / expired* from evidence (below).
4. **Money never goes backwards.** Paid is never overwritten by a late failure. Failed/cancelled/expired payments can still become paid if Hubtel later confirms the money was taken.
5. **The customer is never left spinning.** The status page checks for a limited time (about 3 minutes, at most 40 checks, stops after repeated errors) and then shows a definite message with buttons.
6. **Retry = same order.** "Try again" starts a new payment for the *same* order. No duplicate orders, and no new charge session while an earlier one might still be paid.

## What each status means

| Our status | Meaning | Evidence needed | Customer sees |
|---|---|---|---|
| `initiated` | Payment record created, Hubtel page not yet created | — | "Checking…" briefly |
| `pending` | Hubtel page exists; outcome not known | — | "Waiting for confirmation" while checking; after the checking window: "Still being processed" + Check again |
| `success` | Paid | Hubtel status check = Paid, amount and reference match | "Payment successful! Your order has been confirmed." |
| `failed` | Did not go through | Hubtel callback code `2001` **and** status check = Unpaid | "Payment didn't go through… try again" |
| `cancelled` | Customer backed out | Customer returned via the **cancel link** **and** status check = Unpaid | "Payment cancelled… try again whenever you're ready" |
| `expired` | Nobody finished in time | Our **30-minute window** passed **and** status check = Unpaid | "This payment session has expired" |
| `refunded` | Hubtel reports a refund | status check = Refunded | "This payment was refunded" |
| `review` | Paid, but something doesn't add up (e.g. amount differs) | Paid but amount mismatch / duplicate payment | "Payment received — we're reviewing your order" |
| *(unverifiable)* | Not a stored status: Hubtel could not be asked right now | check failed / blocked | "We can't confirm your payment yet" |

Order of "strength" (the database refuses to move down): `initiated` < `pending` < `abandoned`/`expired` < `failed`/`cancelled` < `success`. The exception is the one that matters: a verified **Paid** can always settle.

## The paths

**Happy path.** Customer pays on Hubtel → Hubtel calls our callback *and* sends the customer back → we ask Hubtel's status check → **Paid** → order paid, stock reduced once, one receipt e-mail, tracking code shown.

**Customer cancels.** Customer taps cancel on Hubtel → returns to our cancel link → we ask Hubtel → **Unpaid** → marked **cancelled** on the *first* check; the spinner ends and "Try again" is offered. If Hubtel says Paid instead, the customer is shown **Paid**, not cancelled.

**Customer abandons / closes the browser.** Nothing comes back. The background job wakes every minute but looks at each payment on a schedule: first **5 minutes after it started** (Hubtel's own advice), then every minute until 15 minutes, then every 5 minutes until 2 hours, then every 30 minutes. While Hubtel says Unpaid and the window is open the payment stays **pending** (honest, not failed). After 30 minutes with Unpaid → **expired**. Revisiting `/checkout/callback?reference=…` (or the "payment in progress" banner) always shows the current truth.

**Callback never arrives.** Same job. It does not need the callback; it asks Hubtel directly. If Hubtel pays later, it settles.

**Callback arrives late or twice.** It is saved once (duplicates are recognised), and still only a hint. A late "pending/success" claim cannot revive a cancelled payment; only Hubtel saying Paid can.

**Fake or wrong callback.** The callback address contains a secret part unique to each payment. Wrong token → rejected, nothing stored. A callback that *claims* paid but Hubtel says Unpaid changes nothing.

**Hubtel unreachable (e.g. IP not allow-listed).** Nothing is guessed. The customer sees "We can't confirm your payment yet — don't pay again". The job retries; once Hubtel answers, it settles.

**Retry after cancel/failure.** New attempt, same order, new reference. Before it, earlier attempts are checked with Hubtel; if one was actually paid the retry is refused with "already paid". If an earlier attempt cannot be verified and is still inside its window, retry is blocked ("cannot verify") so nobody is charged blindly.

## Timings (all in code, easy to find)

| What | Value | Where |
|---|---|---|
| Status page checking window | ~3 min, ≤ 40 checks, stops after repeated errors | `createPaymentPoller` in `src/lib/payment-state.ts` |
| Browser check spacing | 2–15 s | same |
| Our payment window (→ `expired`) | 30 minutes | `payments.expires_at` set when the attempt starts |
| Background job | every minute; ≤ 10 payments per run; 6 s per Hubtel call | `netlify/functions/…`, `reconcile.ts` |
| How long the job keeps watching | open payments: until resolved (every 30 min after 2 h). Closed-but-unpaid (failed/cancelled/expired): 3 days, to catch a late payment | `payment_next_check` in the migration |
| Hubtel call timeouts | start 8 s, status 6 s | `hubtel.server.ts` |

## Where this was proven

See `TESTING_REPORT.md`: every row above has a named test using a real Postgres database and a pretend Hubtel. What a pretend Hubtel **cannot** prove is listed there too.
