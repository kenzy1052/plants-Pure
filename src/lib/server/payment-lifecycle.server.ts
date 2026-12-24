import { trackingCode } from "../tracking";
import { cleanProviderMessage, type PaymentState, type PublicPaymentStatus } from "../payment-state";
import {
  callbackToken,
  checkTransactionStatus,
  decideFromStatusCheck,
  HUBTEL_REFERENCE,
  HubtelConfigError,
  HubtelError,
  initiateCheckout,
  loadHubtelConfig,
  newPaymentReference,
  parseCallback,
  paymentUrls,
  safeDescription,
  verifyCallbackToken,
  type HubtelConfig,
  type StatusCheck,
} from "./hubtel.server";
import type { HttpFn } from "./hubtel-transport.server";
import { httpRequest } from "./hubtel-transport.server";
import { getAdminClient, mapCheckoutDbError, PublicError } from "./payments.server";

/**
 * The payment lifecycle: start, verify, recover.
 *
 * Money rules (all enforced again inside Postgres by apply_payment_result):
 *  1. Only a Hubtel status check that says "Paid" can mark an order paid. Callbacks and browser redirects are hints.
 *  2. A paid payment is never overwritten by a late failure / cancel / pending notice.
 *  3. "Unpaid" is never turned into failed / cancelled / expired without evidence (see decideFromStatusCheck).
 *  4. If Hubtel cannot be reached we say so. We never guess, and we never leave the page spinning.
 */

// ---------------------------------------------------------------------------------------------------------------
// Plumbing
// ---------------------------------------------------------------------------------------------------------------

export type RpcResult = { data: unknown; error: { message?: string; details?: string | null; code?: string } | null };
/** The only thing the lifecycle needs from the database client. (supabase-js satisfies it.) */
export type RpcClient = { rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<RpcResult> };

export type Deps = {
  admin?: RpcClient;
  http?: HttpFn;
  now?: () => Date;
  config?: () => HubtelConfig;
  /** Sends the order confirmation e-mail after a payment is confirmed. Best effort. */
  afterPaid?: (admin: RpcClient, orderId: string) => Promise<unknown>;
};

const resolve = (deps: Deps = {}) => ({
  admin: deps.admin ?? (getAdminClient() as unknown as RpcClient),
  http: deps.http ?? httpRequest,
  now: deps.now ?? (() => new Date()),
  config: deps.config ?? (() => loadHubtelConfig()),
  afterPaid:
    deps.afterPaid ??
    (async (admin: RpcClient, orderId: string) => {
      const { sendOrderConfirmationIfNeeded } = await import("./email.server");
      const { alertNewOrder } = await import("./alerts.server");
      await alertNewOrder(admin as never, orderId); // tell the shop first; never throws
      return sendOrderConfirmationIfNeeded(admin as never, orderId);
    }),
});

/** One line of JSON per event: easy to search in Netlify's function logs and to show Hubtel during UAT. No secrets, no customer details. */
export function plog(event: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({ evt: `payments.${event}`, ...fields });
  if (/\b(fail|error|mismatch|stuck|unavailable|rejected)/.test(event)) console.warn(line);
  else console.log(line);
}

async function rpc<T = unknown>(admin: RpcClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await admin.rpc(fn, args);
  if (error) throw Object.assign(new Error(error.message ?? `${fn} failed`), { details: error.details, code: error.code });
  return data as T;
}

// ---------------------------------------------------------------------------------------------------------------
// Snapshot of a payment (one database read)
// ---------------------------------------------------------------------------------------------------------------

export type Attempt = { reference: string; status: string; provider: string; created_at: string; expires_at: string | null; cancel_signalled_at: string | null };

export type Snapshot = {
  payment: {
    provider: string;
    reference: string;
    status: string;
    amount_minor: number;
    currency: string;
    checkout_url: string | null;
    checkout_id: string | null;
    created_at: string;
    expires_at: string | null;
    cancel_signalled_at: string | null;
    returned_at: string | null;
    last_callback_at: string | null;
    last_callback_code: string | null;
    last_provider_status: string | null;
    last_checked_at: string | null;
    check_failures: number;
    failure_reason: string | null;
    gateway_response: string | null;
  };
  order: { id: string; order_number: number; public_id: string; payment_status: string; total_amount: number | string; currency: string };
  attempts: Attempt[];
};

export async function loadSnapshot(admin: RpcClient, reference: string): Promise<Snapshot | null> {
  return (await rpc<Snapshot | null>(admin, "get_payment_snapshot", { p_reference: reference })) ?? null;
}

const OPEN = new Set(["initiated", "pending"]);
const CLOSED_SOFT = new Set(["failed", "cancelled", "expired", "abandoned"]);
const FINAL = new Set(["success", "refunded", "review"]);

// ---------------------------------------------------------------------------------------------------------------
// Verify with Hubtel and apply
// ---------------------------------------------------------------------------------------------------------------

export type VerifyResult =
  | { outcome: "not_found" }
  | { outcome: "legacy" } // a Paystack-era payment: read-only history
  | { outcome: "final"; status: string } // already paid / refunded / under review: nothing to ask
  | { outcome: "skipped"; reason: "recently_checked" }
  | { outcome: "unavailable"; reason: string }
  | { outcome: "verified"; hubtel: "Paid" | "Unpaid" | "Refunded"; applied: string; transitioned: boolean; reason: string };

export type VerifySource = "customer" | "callback" | "reconcile" | "retry";

function parseDate(v: string | null | undefined, now: Date): string | null {
  if (!v) return null;
  const t = Date.parse(v);
  if (!Number.isFinite(t) || t > now.getTime() + 5 * 60_000) return null;
  return new Date(t).toISOString();
}

/**
 * Asks Hubtel about one payment and applies what that proves. Safe to call from anywhere, any number of
 * times: the database ignores anything that would move a payment backwards.
 */
export async function verifyAndApplyPayment(reference: string, opts: { source: VerifySource; throttle?: boolean }, deps: Deps = {}): Promise<VerifyResult> {
  const d = resolve(deps);
  const snap = await loadSnapshot(d.admin, reference);
  if (!snap) return { outcome: "not_found" };
  const pay = snap.payment;
  if (pay.provider !== "hubtel") return { outcome: "legacy" };
  if (FINAL.has(pay.status)) return { outcome: "final", status: pay.status };

  if (opts.throttle) {
    const ok = await rpc<boolean>(d.admin, "claim_payment_check", { p_reference: reference });
    if (!ok) return { outcome: "skipped", reason: "recently_checked" };
  }

  let cfg: HubtelConfig;
  try {
    cfg = d.config();
  } catch (err) {
    const msg = err instanceof HubtelConfigError ? err.message : "configuration error";
    plog("verification_unavailable", { reference, source: opts.source, reason: "not_configured", detail: msg });
    await rpc(d.admin, "note_payment_signal", { p_reference: reference, p_kind: "status_failed", p_detail: "not_configured" });
    return { outcome: "unavailable", reason: "not_configured" };
  }

  let check: StatusCheck;
  try {
    check = await checkTransactionStatus(cfg, reference, d.http);
  } catch (err) {
    const kind = err instanceof HubtelError ? err.kind : "network";
    const detail = err instanceof Error ? err.message : "unknown error";
    plog("verification_unavailable", { reference, source: opts.source, reason: kind, http: err instanceof HubtelError ? err.httpStatus : undefined, consecutiveFailures: pay.check_failures + 1 });
    if (pay.check_failures + 1 >= 5) plog("verification_stuck", { reference, failures: pay.check_failures + 1, hint: kind === "ip_blocked" ? "Hubtel is refusing this server's IP: check the static IP / allow-list setup" : "check Hubtel status and credentials" });
    await rpc(d.admin, "note_payment_signal", { p_reference: reference, p_kind: "status_failed", p_code: kind, p_detail: `${kind}: ${detail}` });
    return { outcome: "unavailable", reason: kind };
  }

  if (check.clientReference !== null && check.clientReference !== reference) {
    plog("reference_mismatch", { reference, hubtelReference: check.clientReference });
    await rpc(d.admin, "note_payment_signal", { p_reference: reference, p_kind: "status_failed", p_code: "reference_mismatch", p_detail: "Hubtel answered for a different clientReference" });
    return { outcome: "unavailable", reason: "reference_mismatch" };
  }

  await rpc(d.admin, "note_payment_signal", { p_reference: reference, p_kind: "status_ok", p_raw_status: check.rawStatus, p_external_id: check.externalTransactionId });

  // Keep one copy of each distinct answer as evidence (investigation, UAT). The ledger de-duplicates by key.
  if (pay.last_provider_status !== check.rawStatus) {
    try {
      const led = await rpc<{ event_id: number }>(d.admin, "record_payment_event", { p_dedupe_key: `status_check:${reference}:${check.rawStatus}`, p_event_type: "status_check", p_reference: reference, p_payload: check.raw ?? {} });
      await rpc(d.admin, "complete_payment_event", { p_event_id: led.event_id, p_status: "processed", p_error: null });
    } catch (err) {
      plog("evidence_failed", { reference, err: String(err) });
    }
  }

  const decision = decideFromStatusCheck(
    check,
    {
      status: pay.status,
      cancelSignalled: pay.cancel_signalled_at !== null,
      lastCallbackCode: pay.last_callback_code,
      expiresAt: pay.expires_at ? new Date(pay.expires_at) : null,
    },
    d.now(),
  );

  // Nothing to change: the payment is already pending and Hubtel still says Unpaid, or we already hold this status.
  const unchanged = decision.providerStatus === pay.status || (decision.providerStatus === "pending" && pay.status === "initiated");
  if (unchanged) {
    plog("checked", { reference, source: opts.source, hubtel: check.rawStatus, decision: decision.providerStatus, changed: false });
    return { outcome: "verified", hubtel: check.rawStatus as "Paid" | "Unpaid" | "Refunded", applied: pay.status, transitioned: false, reason: decision.reason };
  }

  const isPaid = decision.providerStatus === "success";
  const applied = await rpc<{ outcome: string; transitioned: boolean; order_id?: string }>(d.admin, "apply_payment_result", {
    p_reference: reference,
    p_provider_status: decision.providerStatus,
    p_paid_amount_minor: isPaid ? check.amountMinor : null,
    p_currency: isPaid ? (check.currency ?? "GHS") : null,
    p_provider_txn_id: check.transactionId,
    p_channel: check.paymentMethod,
    p_gateway_response: isPaid ? `Hubtel: Paid${check.paymentMethod ? ` (${check.paymentMethod})` : ""}` : decision.providerStatus === "failed" ? (pay.gateway_response ?? decision.reason) : decision.reason,
    p_paid_at: isPaid ? parseDate(check.date, d.now()) : null,
  });

  plog("applied", { reference, source: opts.source, hubtel: check.rawStatus, decision: decision.providerStatus, outcome: applied.outcome, transitioned: applied.transitioned });

  if (applied.transitioned && applied.outcome === "paid" && applied.order_id) {
    try {
      await d.afterPaid(d.admin, applied.order_id);
    } catch (err) {
      plog("email_failed", { orderId: applied.order_id, err: String(err) });
    }
  }
  if (["mismatch", "duplicate_payment", "paid_after_cancellation"].includes(applied.outcome)) {
    plog("needs_review", { reference, outcome: applied.outcome });
  }
  return { outcome: "verified", hubtel: check.rawStatus as "Paid" | "Unpaid" | "Refunded", applied: applied.outcome, transitioned: applied.transitioned, reason: decision.reason };
}

// ---------------------------------------------------------------------------------------------------------------
// What the customer sees
// ---------------------------------------------------------------------------------------------------------------

export function toPublicStatus(snap: Snapshot, verification: "ok" | "unavailable", now: Date = new Date()): PublicPaymentStatus {
  const p = snap.payment;
  const o = snap.order;
  const orderPaid = o.payment_status === "paid";

  let state: PaymentState;
  if (p.status === "success" || orderPaid) state = o.payment_status === "refunded" ? "refunded" : "paid";
  else if (p.status === "refunded" || o.payment_status === "refunded") state = "refunded";
  else if (p.status === "review" || o.payment_status === "review") state = "needs_review";
  else if (o.payment_status === "cancelled") state = "cancelled";
  else if (p.status === "failed") state = "failed";
  else if (p.status === "cancelled") state = "cancelled";
  else if (p.status === "expired" || p.status === "abandoned") state = "expired";
  else state = "pending";

  const legacy = p.provider !== "hubtel" && state === "pending";
  const closed = state === "failed" || state === "cancelled" || state === "expired";
  const canRetry = closed && (o.payment_status === "pending" || o.payment_status === "failed");
  const cancelRequested = state === "pending" && p.cancel_signalled_at !== null;
  const ageSeconds = Math.max(0, Math.round((now.getTime() - Date.parse(p.created_at)) / 1000));

  let pollAfterMs: number | null = null;
  if (state === "pending" && !legacy) pollAfterMs = verification === "unavailable" ? 10_000 : cancelRequested ? 2_000 : ageSeconds < 90 ? 3_000 : 5_000;

  return {
    reference: p.reference,
    orderNumber: o.order_number,
    state,
    verification: state === "pending" ? verification : "ok",
    amount: Number(o.total_amount),
    currency: o.currency,
    trackingCode: state === "paid" || state === "needs_review" ? trackingCode(o.order_number, o.public_id) : null,
    canRetry,
    cancelRequested,
    legacy,
    ageSeconds,
    providerMessage: state === "failed" ? cleanProviderMessage(p.gateway_response ?? p.failure_reason) : null,
    pollAfterMs,
  };
}

/**
 * Status for the payment page. `hint` says how the customer arrived:
 *   "cancelled" = through Hubtel's cancellation link (recorded as a hint; Hubtel is asked before we conclude)
 *   "returned"  = through the return link.
 * Verification is rate-limited per payment, so a busy browser tab cannot hammer Hubtel.
 */
export async function getPaymentStatus(reference: string, opts: { hint?: "cancelled" | "returned" } = {}, deps: Deps = {}): Promise<PublicPaymentStatus | null> {
  const d = resolve(deps);
  let snap = await loadSnapshot(d.admin, reference);
  if (!snap) return null;

  if (snap.payment.provider === "hubtel" && !FINAL.has(snap.payment.status)) {
    if (opts.hint === "cancelled") await rpc(d.admin, "note_payment_signal", { p_reference: reference, p_kind: "customer_cancelled" });
    else if (opts.hint === "returned") await rpc(d.admin, "note_payment_signal", { p_reference: reference, p_kind: "customer_returned" });
  }

  let verification: "ok" | "unavailable" = "ok";
  if (snap.payment.provider === "hubtel" && !FINAL.has(snap.payment.status) && snap.order.payment_status !== "paid") {
    try {
      const v = await verifyAndApplyPayment(reference, { source: "customer", throttle: true }, { ...deps, admin: d.admin });
      if (v.outcome === "unavailable") verification = "unavailable";
      else if (v.outcome === "skipped" && snap.payment.check_failures > 0) verification = "unavailable";
    } catch (err) {
      plog("status_failed", { reference, err: String(err) });
      verification = "unavailable";
    }
    snap = (await loadSnapshot(d.admin, reference)) ?? snap;
  }
  return toPublicStatus(snap, verification, d.now());
}

// ---------------------------------------------------------------------------------------------------------------
// Starting and retrying a payment
// ---------------------------------------------------------------------------------------------------------------

function publicFromHubtel(err: unknown): PublicError {
  // The code is safe to show: variable names and Hubtel's status numbers only, never a key or value.
  const tag = (code: string) => ` (code ${code})`;
  if (err instanceof HubtelConfigError)
    return new PublicError("Payments are not available right now. Please try again shortly." + tag(`SETUP ${err.missing.map((m) => m.split(" ")[0]).join(", ")}`), "not_configured");
  if (err instanceof HubtelError) {
    const code = tag(["HUBTEL", err.kind, err.httpStatus, err.hubtelCode].filter(Boolean).join("-"));
    if (err.kind === "auth") return new PublicError("Payments are not available right now. Please try again shortly." + code, "not_configured");
    // Hubtel's documented codes for a request that was refused at the start.
    if (err.hubtelCode === "4070") return new PublicError("We can't process a payment of this amount right now. Please contact us and we'll help you complete your order." + code, "upstream");
    if (err.hubtelCode === "4000") return new PublicError("Some of your details weren't accepted by the payment provider. Please check your name and phone number, then try again." + code, "upstream");
    if (err.hubtelCode === "0005") return new PublicError("The payment network couldn't be reached. Please try again in a few minutes." + code, "upstream");
    if (err.kind === "timeout" || err.kind === "network" || err.kind === "upstream") return new PublicError("The payment provider took too long to respond. Please try again." + code, "upstream");
    return new PublicError("We couldn't start your payment. Please try again." + code, "upstream");
  }
  return new PublicError("We couldn't start your payment. Please try again. (code START)", "upstream");
}

/**
 * Before a customer is given a NEW payment for an order, make sure an earlier attempt did not already succeed
 * (Hubtel: never create another charge while the outcome of the first is unknown).
 */
export async function settlePreviousAttempts(orderId: string, deps: Deps = {}): Promise<void> {
  const d = resolve(deps);
  const attempts = await rpc<Attempt[]>(d.admin, "get_order_payment_attempts", { p_order_id: orderId });
  const now = d.now().getTime();
  const relevant = attempts.filter((a) => a.provider === "hubtel" && !FINAL.has(a.status) && now - Date.parse(a.created_at) < 24 * 3600_000).slice(0, 4);
  for (const a of relevant) {
    const v = await verifyAndApplyPayment(a.reference, { source: "retry" }, { ...deps, admin: d.admin });
    if (v.outcome === "verified" && v.hubtel === "Paid") {
      if (v.applied === "paid" || v.applied === "already_success") throw new PublicError("This order has already been paid.", "already_paid");
      throw new PublicError("A payment for this order needs a quick manual check before another can start. Please contact us.", "needs_review");
    }
    const insideWindow = a.expires_at !== null && Date.parse(a.expires_at) > now;
    if (v.outcome === "unavailable" && OPEN.has(a.status) && insideWindow) {
      throw new PublicError("We're temporarily unable to verify your previous payment. Please check again shortly. Do not initiate another payment until your previous transaction has been checked.", "verification_unavailable");
    }
  }
}

export type StartedPayment = { checkoutUrl: string; reference: string; orderNumber: number };

/** Creates (or reuses) a payment attempt for an order and returns where to send the customer. */
export async function startPaymentAttempt(order: { orderId: string; orderNumber: number }, deps: Deps = {}): Promise<StartedPayment> {
  const d = resolve(deps);
  let cfg: HubtelConfig;
  try {
    cfg = d.config();
  } catch (err) {
    plog("start_failed", { order: order.orderNumber, reason: "not_configured", detail: err instanceof Error ? err.message : "" });
    throw publicFromHubtel(err);
  }

  const reference = newPaymentReference(order.orderNumber);
  let attempt: { reference: string; authorization_url: string | null; reused: boolean; amount_minor: number | string };
  try {
    attempt = await rpc(d.admin, "begin_payment_attempt", { p_order_id: order.orderId, p_reference: reference });
  } catch (err) {
    throw mapCheckoutDbError(err as { message?: string; details?: string | null });
  }
  if (attempt.reused && attempt.authorization_url) {
    plog("attempt_reused", { reference: attempt.reference, order: order.orderNumber });
    return { checkoutUrl: attempt.authorization_url, reference: attempt.reference, orderNumber: order.orderNumber };
  }

  try {
    const session = await initiateCheckout(
      cfg,
      { reference: attempt.reference, amountMinor: Number(attempt.amount_minor), description: safeDescription(order.orderNumber), ...paymentUrls(cfg, attempt.reference) },
      d.http,
    );
    await rpc(d.admin, "mark_checkout_created", { p_reference: attempt.reference, p_checkout_id: session.checkoutId, p_checkout_url: session.checkoutUrl });
    plog("checkout_created", { reference: attempt.reference, order: order.orderNumber, env: cfg.env });
    return { checkoutUrl: session.checkoutUrl, reference: attempt.reference, orderNumber: order.orderNumber };
  } catch (err) {
    // The customer never receives a checkout address, so no money can move on this attempt: close it.
    const kind = err instanceof HubtelError ? err.kind : "error";
    plog("start_failed", { reference: attempt.reference, order: order.orderNumber, reason: kind, http: err instanceof HubtelError ? err.httpStatus : undefined, hubtelCode: err instanceof HubtelError ? err.hubtelCode : undefined, detail: err instanceof Error ? err.message : "" });
    try {
      await rpc(d.admin, "mark_payment_init_failed", { p_reference: attempt.reference, p_reason: `init_${kind}` });
    } catch (e2) {
      plog("start_cleanup_failed", { reference: attempt.reference, err: String(e2) });
    }
    throw publicFromHubtel(err);
  }
}

/** "Try again" from the payment page: a new attempt for the SAME order (no duplicate order, no new cart needed). */
export async function retryPayment(reference: string, deps: Deps = {}): Promise<StartedPayment> {
  const d = resolve(deps);
  const snap = await loadSnapshot(d.admin, reference);
  if (!snap) throw new PublicError("We could not find that payment.", "not_found");
  const { order } = snap;
  if (order.payment_status === "paid") throw new PublicError("This order has already been paid.", "already_paid");
  if (order.payment_status !== "pending" && order.payment_status !== "failed") throw new PublicError("This order can no longer be paid. Please start a new checkout.", "order_not_payable");
  await settlePreviousAttempts(order.id, { ...deps, admin: d.admin });
  return startPaymentAttempt({ orderId: order.id, orderNumber: order.order_number }, { ...deps, admin: d.admin });
}

// ---------------------------------------------------------------------------------------------------------------
// Hubtel callback
// ---------------------------------------------------------------------------------------------------------------

const MAX_CALLBACK_BYTES = 64 * 1024;

export type CallbackInput = { raw: string; token: string; clientIp: string | null; hasSignatureHeader?: boolean };
export type CallbackResponse = { status: number; body: Record<string, unknown> };

/**
 * Hubtel's callback has no signature (documented). So:
 *   1. the URL we gave Hubtel carries a per-payment secret; a wrong one is refused (401);
 *   2. optionally only Hubtel's published address is accepted;
 *   3. the body is only a HINT: we save it, then ask Hubtel (status check) and act on THAT answer.
 */
export async function handleHubtelCallback(input: CallbackInput, deps: Deps = {}): Promise<CallbackResponse> {
  const d = resolve(deps);
  if (input.raw.length > MAX_CALLBACK_BYTES) return { status: 413, body: { error: "payload_too_large" } };

  let cfg: HubtelConfig;
  try {
    cfg = d.config();
  } catch {
    plog("callback_unavailable", { reason: "not_configured" });
    return { status: 503, body: { error: "not_configured" } };
  }

  let json: unknown;
  try {
    json = JSON.parse(input.raw);
  } catch {
    return { status: 200, body: { received: true, ignored: "unparseable" } };
  }
  const cb = parseCallback(json);
  if (!cb || !cb.reference || !HUBTEL_REFERENCE.test(cb.reference)) {
    plog("callback_ignored", { reason: "no_valid_reference" });
    return { status: 200, body: { received: true, ignored: "no_valid_reference" } };
  }
  const reference = cb.reference;

  // Sandbox integration check: Hubtel's synthetic callbacks cannot know our per-payment secret, so a separate fixed
  // secret is accepted ONLY in sandbox, and ONLY to acknowledge. It never touches a payment or an order.
  if (cfg.certificationToken && input.token === cfg.certificationToken) {
    plog("certification_callback", { reference, code: cb.responseCode, status: cb.status });
    return { status: 200, body: { received: true, certification: true } };
  }

  if (!verifyCallbackToken(cfg.callbackSecret, reference, input.token)) {
    plog("callback_rejected", { reference, reason: "bad_token" });
    return { status: 401, body: { error: "invalid_token" } };
  }
  const ipOk = input.clientIp !== null && cfg.callbackIps.includes(input.clientIp);
  if (cfg.enforceCallbackIp && !ipOk) {
    plog("callback_rejected", { reference, reason: "ip_not_allowed", ip: input.clientIp });
    return { status: 403, body: { error: "ip_not_allowed" } };
  }
  if (!ipOk) plog("callback_ip_note", { reference, ip: input.clientIp, expected: cfg.callbackIps, enforced: false, sandboxSignatureHeader: input.hasSignatureHeader ?? false });

  const dedupeKey = `callback:${reference}:${cb.responseCode ?? ""}:${cb.status ?? ""}:${cb.checkoutId ?? ""}`;
  const ledger = await rpc<{ event_id: number; already_processed: boolean }>(d.admin, "record_payment_event", { p_dedupe_key: dedupeKey, p_event_type: "online_checkout_callback", p_reference: reference, p_payload: json });
  if (ledger.already_processed) {
    plog("callback_duplicate", { reference, code: cb.responseCode });
    return { status: 200, body: { received: true, duplicate: true } };
  }

  const snap = await loadSnapshot(d.admin, reference);
  if (!snap) {
    await rpc(d.admin, "complete_payment_event", { p_event_id: ledger.event_id, p_status: "ignored", p_error: "unknown_reference" });
    plog("callback_ignored", { reference, reason: "unknown_reference" });
    return { status: 200, body: { received: true, ignored: "unknown_reference" } };
  }

  // Cross-checks: logged for investigation. The status check (below) is what decides.
  if (cb.checkoutId && snap.payment.checkout_id && cb.checkoutId !== snap.payment.checkout_id) plog("callback_checkout_id_mismatch", { reference });
  if (cb.amountMinor !== null && cb.amountMinor !== Number(snap.payment.amount_minor)) plog("callback_amount_mismatch", { reference, claimed: cb.amountMinor, expected: Number(snap.payment.amount_minor) });

  await rpc(d.admin, "note_payment_signal", { p_reference: reference, p_kind: "callback", p_code: cb.responseCode ?? "none", p_detail: cb.description });
  plog("callback_received", { reference, code: cb.responseCode, status: cb.status, claim: cb.claim });

  const v = await verifyAndApplyPayment(reference, { source: "callback" }, { ...deps, admin: d.admin });
  let verified = v.outcome === "verified" || v.outcome === "final" || v.outcome === "legacy";
  let error: string = verified ? (v.outcome === "verified" ? v.applied : v.outcome) : `verification_${v.outcome}${"reason" in v ? `_${v.reason}` : ""}`;
  // The callback said "paid" but Hubtel does not confirm it (yet). Do not file this away as done: keep the event
  // retryable (Hubtel's repeat of the same callback will be looked at again) and look again very soon.
  if (cb.claim === "success" && v.outcome === "verified" && v.hubtel === "Unpaid") {
    verified = false;
    error = "claimed_paid_not_confirmed";
    await rpc(d.admin, "note_payment_signal", { p_reference: reference, p_kind: "recheck_soon" });
    plog("callback_claim_not_confirmed", { reference });
  }
  await rpc(d.admin, "complete_payment_event", { p_event_id: ledger.event_id, p_status: verified ? "processed" : "failed", p_error: error });
  return { status: 200, body: { received: true, verified, outcome: v.outcome === "verified" ? v.applied : v.outcome } };
}

// ---------------------------------------------------------------------------------------------------------------
// Background recovery
// ---------------------------------------------------------------------------------------------------------------

export type ReconcileSummary = { claimed: number; verified: number; paid: number; stillUnpaid: number; closed: number; unavailable: number; abandonedUninitiated: number; errors: number };

/**
 * Called every minute by the scheduled job. Picks payments that are due a check, asks Hubtel about each, and
 * applies the answer. It is what resolves payments whose callback never arrived, customers who closed the
 * browser, and checkouts nobody finished. Bounded: at most `limit` payments, all checked in parallel.
 */
export async function reconcilePayments(opts: { limit?: number } = {}, deps: Deps = {}): Promise<ReconcileSummary> {
  const d = resolve(deps);
  const due = await rpc<Array<{ reference: string; status: string; created_at: string; has_checkout: boolean }>>(d.admin, "claim_payments_to_check", { p_limit: opts.limit ?? 10, p_lease: "90 seconds" });
  const s: ReconcileSummary = { claimed: due.length, verified: 0, paid: 0, stillUnpaid: 0, closed: 0, unavailable: 0, abandonedUninitiated: 0, errors: 0 };

  await Promise.all(
    due.map(async (row) => {
      try {
        // Created but never given a checkout page: the customer cannot have paid. Close it so nothing waits on it.
        if (row.status === "initiated" && !row.has_checkout && d.now().getTime() - Date.parse(row.created_at) > 5 * 60_000) {
          await rpc(d.admin, "mark_payment_init_failed", { p_reference: row.reference, p_reason: "initiation_incomplete" });
          s.abandonedUninitiated++;
          return;
        }
        const v = await verifyAndApplyPayment(row.reference, { source: "reconcile" }, { ...deps, admin: d.admin });
        if (v.outcome === "verified") {
          s.verified++;
          if (v.hubtel === "Paid") s.paid++;
          else if (v.applied === "pending" || v.applied === "initiated") s.stillUnpaid++;
          else s.closed++;
        } else if (v.outcome === "unavailable") s.unavailable++;
      } catch (err) {
        s.errors++;
        plog("reconcile_item_failed", { reference: row.reference, err: String(err) });
      }
    }),
  );
  plog("reconcile_done", s);
  return s;
}

// ---------------------------------------------------------------------------------------------------------------
// Hubtel sandbox "integration checks" helper
// ---------------------------------------------------------------------------------------------------------------

/** { fulfilments, status } for a reference, as Hubtel's sandbox integration check expects. Real stored result. */
export async function certificationLookup(reference: string, deps: Deps = {}): Promise<{ fulfilments: number; status: string } | null> {
  const d = resolve(deps);
  const snap = await loadSnapshot(d.admin, reference);
  if (!snap) return null;
  const paid = snap.payment.status === "success" && snap.order.payment_status === "paid";
  return { fulfilments: paid ? 1 : 0, status: paid ? "paid" : snap.payment.status };
}

export { callbackToken };
