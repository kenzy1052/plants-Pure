/**
 * Payment states as the CUSTOMER sees them, the words we use for each, and the bounded poller that keeps the
 * payment page honest. Safe for the browser: no secrets, no server imports.
 *
 * The one rule behind this file: the page may only show a loading spinner while the payment is genuinely
 * undecided AND we are still actively checking. A definitive result (paid, failed, cancelled, expired,
 * needs review, refunded) always ends the spinner, and so does running out of polling time.
 */

export type PaymentState = "paid" | "pending" | "failed" | "cancelled" | "expired" | "needs_review" | "refunded";

export type PublicPaymentStatus = {
  reference: string;
  orderNumber: number;
  state: PaymentState;
  /** "unavailable" = we could not reach Hubtel to confirm right now (the state shown is what we last knew). */
  verification: "ok" | "unavailable";
  amount: number;
  currency: string;
  trackingCode: string | null;
  /** The customer may start a new payment for the same order. */
  canRetry: boolean;
  /** The customer came back through Hubtel's cancel link and we are still confirming it. */
  cancelRequested: boolean;
  /** Started before we moved from Paystack to Hubtel: it can no longer be checked automatically. */
  legacy: boolean;
  ageSeconds: number;
  /** Hubtel's own wording for a failed payment (e.g. "insufficient funds"), cleaned for display. null when there is none. */
  providerMessage: string | null;
  /** How long to wait before asking again. null = this result is final, stop asking. */
  pollAfterMs: number | null;
};

/**
 * Turns Hubtel's failure wording (callback description / status message, code 2001 and friends) into advice the
 * customer can act on. Hubtel groups many causes under one code, so the text is what tells them apart.
 */
export function explainFailure(providerMessage: string | null): string {
  const m = (providerMessage ?? "").toLowerCase();
  if (/insufficient|not enough|balance|limit|counter/.test(m)) return "Your wallet or account doesn't have enough funds, or it has reached a limit. Top up, or use another number or card, then try again.";
  if (/pin|passcode|password/.test(m)) return "The PIN entered was missing or wrong. Please try again and enter your mobile money PIN carefully.";
  if (/time.?out|timed out|expired|session|no response|not approved|did not approve/.test(m)) return "The approval prompt timed out before it was approved. Please try again and approve it as soon as it appears on your phone.";
  if (/declin|card|issuer|bank/.test(m)) return "Your card was declined by your bank. Please try another card, or pay with mobile money.";
  if (/not found|fri|number|channel|msisdn|subscriber|wallet/.test(m)) return "That number couldn't be charged. Check that it matches the network you chose (MTN, Telecel or AT) and try again.";
  if (/processor|network|retry|unable|exception|try again/.test(m)) return "The payment network had a problem. Please try again in a few minutes.";
  return "Your payment was unsuccessful. You haven't been charged for this attempt. Please try again.";
}

/** Keeps only plain, short text from Hubtel before it reaches the page. */
export function cleanProviderMessage(raw: string | null | undefined): string | null {
  const t = (raw ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
  return t || null;
}

/** States that end the story of this payment attempt for the page. */
export const DEFINITIVE_STATES: ReadonlySet<PaymentState> = new Set(["paid", "failed", "cancelled", "expired", "needs_review", "refunded"]);

export function isDefinitive(state: PaymentState): boolean {
  return DEFINITIVE_STATES.has(state);
}

/** Browser storage keys shared by the checkout and payment pages. */
export const CHECKOUT_REQUEST_KEY = "pp:checkout-request"; // sessionStorage: keeps ONE order per unchanged cart+details across the Hubtel redirect
export const PENDING_PAYMENT_KEY = "pp:payment-in-progress"; // localStorage: lets the customer find a payment they started

/** A reference we issued (Hubtel era) or one from the Paystack era (read-only). */
export const REFERENCE_PATTERN = /^(PP\d{1,10}H[0-9a-f]{12}|PP-\d{1,10}-[0-9a-f]{12})$/;

export type ViewTone = "neutral" | "success" | "warning" | "danger";
export type ViewIcon = "spinner" | "check" | "clock" | "cross";
export type ViewAction = "track" | "shop" | "retry" | "check" | "contact" | "checkout";

export type PaymentView = {
  tone: ViewTone;
  icon: ViewIcon;
  title: string;
  body: string;
  /** True only while we are really still checking. Never true for a definitive result. */
  spinner: boolean;
  actions: ViewAction[];
};

export type PollPhase = "active" | "stopped";

/**
 * What to show. `polling` says whether the page is still actively checking. Once it has stopped, a pending
 * payment gets plain wording and a "Check again" button instead of a spinner and "this page updates itself".
 */
export function describePayment(input: { status: PublicPaymentStatus | null; error: string | null; polling: PollPhase }): PaymentView {
  const { status, error, polling } = input;
  if (error) {
    return { tone: "danger", icon: "cross", title: "We couldn't check this payment", body: error, spinner: false, actions: ["check", "contact"] };
  }
  if (!status) {
    return { tone: "neutral", icon: "spinner", title: "Checking your payment…", body: "This only takes a moment.", spinner: true, actions: [] };
  }

  const retry: ViewAction[] = status.canRetry ? ["retry", "checkout"] : ["checkout"];
  switch (status.state) {
    case "paid":
      return { tone: "success", icon: "check", title: "Thank you — payment received", body: "Payment successful! Your order has been confirmed. A receipt is on its way to your email.", spinner: false, actions: ["track", "shop"] };
    case "refunded":
      return { tone: "neutral", icon: "check", title: "This payment was refunded", body: "Hubtel shows this payment as refunded. If you weren't expecting this, please contact us with your order number.", spinner: false, actions: ["contact", "shop"] };
    case "needs_review":
      return { tone: "warning", icon: "clock", title: "Payment received — we're reviewing your order", body: "We'll contact you shortly about your order. You don't need to pay again.", spinner: false, actions: status.trackingCode ? ["track", "contact"] : ["contact"] };
    case "failed":
      return { tone: "danger", icon: "cross", title: "Payment didn't go through", body: explainFailure(status.providerMessage) + (status.providerMessage ? ` Message from Hubtel: "${status.providerMessage}"` : ""), spinner: false, actions: retry };
    case "cancelled":
      return { tone: "neutral", icon: "cross", title: "Payment cancelled", body: "You cancelled this payment. No payment confirmation was received. You can try again whenever you're ready.", spinner: false, actions: retry };
    case "expired":
      return { tone: "neutral", icon: "clock", title: "This payment session has expired", body: "This payment session has expired and no payment was confirmed. You can start a new payment. If you were charged, please contact us with your order number and we'll sort it out.", spinner: false, actions: [...retry, "contact"] };
    case "pending": {
      if (status.legacy) {
        return { tone: "warning", icon: "clock", title: "This payment was started before our payment update", body: "We can no longer check it automatically. Please contact us with your order number and we'll confirm it for you. Please don't pay again until we have.", spinner: false, actions: ["contact"] };
      }
      const active = polling === "active";
      if (status.verification === "unavailable") {
        return { tone: "warning", icon: "clock", title: "We can't confirm your payment yet", body: "We're temporarily unable to verify your payment. Please check again shortly. Do not initiate another payment until your previous transaction has been checked.", spinner: false, actions: ["check", "contact"] };
      }
      if (status.cancelRequested) {
        return {
          tone: "neutral", icon: active ? "spinner" : "clock", title: "Confirming your cancellation",
          body: active ? "You left the payment page. We're confirming with Hubtel that nothing was charged." : "You left the payment page. We're still confirming with Hubtel that nothing was charged. Please check again in a moment.",
          spinner: active, actions: active ? [] : ["check"],
        };
      }
      return {
        tone: "warning", icon: active ? "spinner" : "clock", title: active ? "Waiting for confirmation" : "Still being processed",
        body: active
          ? "Your payment is still being processed. We're checking its status. Please do not make another payment yet."
          : "Your payment is still being processed. We're no longer refreshing this page, but we keep checking in the background. Check again in a minute, and please do not make another payment yet.",
        spinner: active, actions: active ? [] : ["check", "contact"],
      };
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Bounded poller
// ---------------------------------------------------------------------------------------------------------------

export type PollStopReason = "definitive" | "timeout" | "errors" | "manual";

export type PollerOptions = {
  /** Ask the server. May throw (network down). */
  check: () => Promise<PublicPaymentStatus>;
  onStatus: (s: PublicPaymentStatus) => void;
  onError: (e: unknown) => void;
  onStop: (reason: PollStopReason) => void;
  /** Hard ceiling on how long we keep refreshing on our own. Default 3 minutes. */
  maxDurationMs?: number;
  /** Hard ceiling on the number of requests. Default 40. */
  maxChecks?: number;
  /** Give up after this many failed requests in a row. Default 5. */
  maxConsecutiveErrors?: number;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
};

export type Poller = { start: () => void; stop: () => void; checkNow: () => void; readonly running: boolean };

export function createPaymentPoller(opts: PollerOptions): Poller {
  const maxDuration = opts.maxDurationMs ?? 180_000;
  const maxChecks = opts.maxChecks ?? 40;
  const maxErrors = opts.maxConsecutiveErrors ?? 5;
  const now = opts.now ?? (() => Date.now());
  const setT = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearT = opts.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));

  let timer: unknown = null;
  let running = false;
  let startedAt = 0;
  let checks = 0;
  let errors = 0;
  let inFlight = false;
  let generation = 0; // ignore answers that arrive after stop()/restart

  const finish = (reason: PollStopReason) => {
    if (!running) return;
    running = false;
    generation++;
    if (timer !== null) clearT(timer);
    timer = null;
    opts.onStop(reason);
  };

  const schedule = (ms: number) => {
    if (!running) return;
    if (now() - startedAt + ms > maxDuration || checks >= maxChecks) return finish("timeout");
    timer = setT(() => void run(), ms);
  };

  const run = async () => {
    if (!running || inFlight) return;
    inFlight = true;
    const gen = generation;
    checks++;
    try {
      const s = await opts.check();
      if (gen !== generation) return;
      errors = 0;
      opts.onStatus(s);
      if (isDefinitive(s.state) || s.pollAfterMs === null) return finish("definitive");
      schedule(Math.min(Math.max(s.pollAfterMs, 2_000), 15_000));
    } catch (e) {
      if (gen !== generation) return;
      errors++;
      opts.onError(e);
      if (errors >= maxErrors) return finish("errors");
      schedule(Math.min(3_000 * 2 ** (errors - 1), 15_000));
    } finally {
      inFlight = false;
    }
  };

  const api: Poller = {
    start() {
      if (running) return;
      running = true;
      startedAt = now();
      checks = 0;
      errors = 0;
      inFlight = false; // an answer still on its way from a stopped run is ignored via `generation`
      generation++;
      void run();
    },
    stop() {
      finish("manual");
    },
    /** "Check again" button / tab became visible again: one fresh round of bounded polling. */
    checkNow() {
      if (running) {
        if (timer !== null) clearT(timer);
        timer = null;
        void run();
        return;
      }
      api.start();
    },
    get running() {
      return running;
    },
  };
  return api;
}
