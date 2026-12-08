# Hubtel UAT guide (Plants & Pure)

Hubtel's go-live review asks for: **a meeting**, **sample callbacks for each API**, **a sample status-check response**, **the live app link**, and **the integration-flow document**. This guide shows how to produce real evidence. Never submit invented samples. Anything labelled ILLUSTRATIVE in our documents is only an example of the *shape*.

## Before you start
* Section E–F of `HUBTEL_MIGRATION_README.md` done (keys, variables, static IP allow-listed).
* App deployed with `HUBTEL_ENV=sandbox`, `APP_URL` = the https address of that deploy. Optionally `HUBTEL_CERTIFICATION_ROUTE=true`.
* Hubtel's testing page lists special Sandbox phone numbers (for example one that never responds, one whose callback is lost). Use those; do not use real customers' numbers.

## Demonstrations (do each once, note the order number and reference)

| # | Demo | How | What you should see | Evidence to save |
|---|---|---|---|---|
| 1 | **Successful Mobile Money payment** | Checkout → Pay → complete on Hubtel | Status page: "Payment successful!", order paid, one receipt e-mail | callback + status check (Paid) |
| 2 | **Successful card payment** | Same, choose card | Same | callback + status check |
| 3 | **Customer cancels** | On the Hubtel page press cancel/back | Status page says **Payment cancelled** within seconds; **no endless spinner**; "Try again" works and keeps the same order number | screenshot, status check (Unpaid) |
| 4 | **Abandoned** | Start payment, close the tab, wait | Reopen the status link: "Still being processed" (not failed). After 30 min with nothing paid: **expired** | screenshots, `payments` row |
| 5 | **Callback never arrives** | Use Hubtel's "lost callback" test number | Order still becomes paid: if the customer returns, the status page asks Hubtel at once; if they never return, the background job does it about **5–6 minutes** after the payment started | Netlify function log lines `payments.reconcile_job` |
| 6 | **Failed payment** | Use a failing test number / wrong PIN | "Payment didn't go through", try again offered | callback with code `2001` |
| 7 | **Delayed callback** | Customer returns first, callback later | Shows "Waiting for confirmation", then resolves | timestamps |
| 8 | **Retry** | After 3/6 press "Try again" | Same order, new reference, can succeed | two references on one order |
| 9 | **Integration check (Sandbox only)** | `GET <APP_URL>/hubtel/certification/orders/<reference>` | `{"fulfilments":1,"status":"paid"}` only for verified payments | the JSON |

## Collecting the real samples
```bash
# one real status-check answer from the allow-listed machine/IP (personal data masked, saved to uat-samples/)
node scripts/hubtel/check-status.mjs PP123H0a1b2c3d4e5f --save

# real callbacks + status answers your app recorded (masked) → uat-samples/*.json
node scripts/hubtel/export-uat-samples.mjs --limit 50
```
Do **not** use `scripts/hubtel/simulate-callback.mjs` for Hubtel evidence: it sends a made-up callback to *your own* app for local testing only.

## The meeting — suggested talking points
1. Show the integration-flow PDF (`docs/hubtel/Plants-and-Pure-Hubtel-Integration-Flow.pdf`).
2. Explain the rule: **callbacks and redirects are hints; only your status check marks an order paid.**
3. Demo 1, 3 and 5 live.
4. Show the static IP(s) and that `check-status.mjs` works through them.
5. Ask Hubtel: *Does `payproxyapi…/items/initiate` also require an allow-listed IP? What is the exact Sandbox checkout address? Any extra fields/limits for our description or reference? Fees?* (Fees are not stated in the documents we read and are not assumed anywhere.)

## Hand-over checklist
- [ ] Live app link (Sandbox) and, after approval, production link
- [ ] Integration-flow PDF
- [ ] `uat-samples/real-callbacks.json`, `real-status-checks.json`
- [ ] A saved `check-status` output
- [ ] Screenshots for demos 3, 4, 5
