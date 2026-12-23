import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFINITIVE_STATES,
  REFERENCE_PATTERN,
  createPaymentPoller,
  describePayment,
  explainFailure,
  cleanProviderMessage,
  isDefinitive,
  type PaymentState,
  type PollStopReason,
  type PublicPaymentStatus,
} from "@/lib/payment-state";

function status(over: Partial<PublicPaymentStatus> = {}): PublicPaymentStatus {
  return {
    reference: "PP12H0123456789ab",
    orderNumber: 12,
    state: "pending",
    verification: "ok",
    amount: 100,
    currency: "GHS",
    trackingCode: null,
    canRetry: false,
    cancelRequested: false,
    legacy: false,
    ageSeconds: 10,
    providerMessage: null,
    pollAfterMs: 3000,
    ...over,
  };
}

const ALL_STATES: PaymentState[] = ["paid", "pending", "failed", "cancelled", "expired", "needs_review", "refunded"];

describe("describePayment — the spinner may only show while we are really still checking", () => {
  it("shows a spinner only for 'no answer yet' and nothing else but active pending", () => {
    expect(describePayment({ status: null, error: null, polling: "active" }).spinner).toBe(true);
  });

  it.each(["paid", "failed", "cancelled", "expired", "needs_review", "refunded"] as PaymentState[])(
    "never shows a spinner for definitive state %s (polling active or stopped)",
    (state) => {
      for (const polling of ["active", "stopped"] as const) {
        const v = describePayment({ status: status({ state, pollAfterMs: null }), error: null, polling });
        expect(v.spinner).toBe(false);
        expect(v.icon).not.toBe("spinner");
      }
    },
  );

  it("pending: spinner while polling is active, NO spinner once polling has stopped", () => {
    const active = describePayment({ status: status(), error: null, polling: "active" });
    const stopped = describePayment({ status: status(), error: null, polling: "stopped" });
    expect(active.spinner).toBe(true);
    expect(stopped.spinner).toBe(false);
    expect(stopped.actions).toContain("check");
    expect(stopped.body).not.toMatch(/updates automatically/i);
  });

  it("cancel requested: spinner only while active, then a Check again button", () => {
    const active = describePayment({ status: status({ cancelRequested: true }), error: null, polling: "active" });
    const stopped = describePayment({ status: status({ cancelRequested: true }), error: null, polling: "stopped" });
    expect(active.spinner).toBe(true);
    expect(stopped.spinner).toBe(false);
    expect(stopped.actions).toContain("check");
  });

  it("verification unavailable: no spinner, says we cannot confirm yet, warns not to pay again", () => {
    const v = describePayment({ status: status({ verification: "unavailable" }), error: null, polling: "active" });
    expect(v.spinner).toBe(false);
    expect(v.title).toMatch(/can't confirm/i);
    expect(v.body).toMatch(/do not initiate another payment/i);
    expect(v.actions).toContain("check");
  });

  it("legacy Paystack pending: no spinner, asks the customer to contact us", () => {
    const v = describePayment({ status: status({ legacy: true }), error: null, polling: "active" });
    expect(v.spinner).toBe(false);
    expect(v.actions).toEqual(["contact"]);
  });

  it("an error ends the spinner and offers check/contact", () => {
    const v = describePayment({ status: null, error: "Network down", polling: "active" });
    expect(v.spinner).toBe(false);
    expect(v.body).toBe("Network down");
    expect(v.actions).toEqual(["check", "contact"]);
  });

  it("wording carries the meaning the owner asked for", () => {
    const get = (state: PaymentState, over: Partial<PublicPaymentStatus> = {}) =>
      describePayment({ status: status({ state, canRetry: true, pollAfterMs: null, ...over }), error: null, polling: "stopped" });
    expect(get("paid").body).toMatch(/payment successful/i);
    expect(get("failed").body).toMatch(/unsuccessful/i);
    expect(get("cancelled").body).toMatch(/cancelled this payment/i);
    expect(get("cancelled").body).toMatch(/no payment confirmation was received/i);
    expect(get("expired").title).toMatch(/expired/i);
    expect(get("expired").body).toMatch(/contact us/i);
    expect(get("pending").body).toMatch(/do not make another payment/i);
    expect(get("needs_review").body).toMatch(/don't need to pay again/i);
  });

  it("retry is offered only when the server says the same order can be retried", () => {
    expect(describePayment({ status: status({ state: "failed", canRetry: true, pollAfterMs: null }), error: null, polling: "stopped" }).actions).toContain("retry");
    expect(describePayment({ status: status({ state: "failed", canRetry: false, pollAfterMs: null }), error: null, polling: "stopped" }).actions).not.toContain("retry");
  });

  it("paid offers tracking; needs_review only offers tracking when a code exists", () => {
    expect(describePayment({ status: status({ state: "paid" }), error: null, polling: "stopped" }).actions).toContain("track");
    expect(describePayment({ status: status({ state: "needs_review", trackingCode: null }), error: null, polling: "stopped" }).actions).not.toContain("track");
    expect(describePayment({ status: status({ state: "needs_review", trackingCode: "ABC" }), error: null, polling: "stopped" }).actions).toContain("track");
  });

  it("every state yields a view with a non-empty title and body", () => {
    for (const state of ALL_STATES) {
      const v = describePayment({ status: status({ state }), error: null, polling: "stopped" });
      expect(v.title.length).toBeGreaterThan(3);
      expect(v.body.length).toBeGreaterThan(10);
    }
  });
});

describe("isDefinitive / DEFINITIVE_STATES", () => {
  it("only 'pending' is non-definitive", () => {
    for (const s of ALL_STATES) expect(isDefinitive(s)).toBe(s !== "pending");
    expect(DEFINITIVE_STATES.has("pending")).toBe(false);
  });
});

describe("REFERENCE_PATTERN", () => {
  it("accepts Hubtel-era and legacy references, rejects junk", () => {
    expect(REFERENCE_PATTERN.test("PP12H0123456789ab")).toBe(true);
    expect(REFERENCE_PATTERN.test("PP-12-0123456789ab")).toBe(true);
    for (const bad of ["", "pp12h0123456789ab", "PP12H0123456789a", "PP12H0123456789abc", "PPH0123456789ab", "PP12H0123456789ZZ", "../etc/passwd", "PP12H0123456789ab\n x"]) {
      expect(REFERENCE_PATTERN.test(bad)).toBe(false);
    }
  });
});

describe("createPaymentPoller (fake timers)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function harness(
    answers: Array<PublicPaymentStatus | Error | (() => Promise<PublicPaymentStatus>)>,
    opts: { maxDurationMs?: number; maxChecks?: number; maxConsecutiveErrors?: number } = {},
  ) {
    const stops: PollStopReason[] = [];
    const seen: PublicPaymentStatus[] = [];
    const errs: unknown[] = [];
    let i = 0;
    const check = vi.fn(async () => {
      const a = answers[Math.min(i++, answers.length - 1)];
      if (a instanceof Error) throw a;
      if (typeof a === "function") return a();
      return a as PublicPaymentStatus;
    });
    const poller = createPaymentPoller({
      check,
      onStatus: (s) => seen.push(s),
      onError: (e) => errs.push(e),
      onStop: (r) => stops.push(r),
      now: () => Date.now(),
      ...opts,
    });
    return { poller, check, stops, seen, errs };
  }

  it("stops immediately at a definitive state", async () => {
    const h = harness([status({ state: "paid", pollAfterMs: null })]);
    h.poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.stops).toEqual(["definitive"]);
    expect(h.poller.running).toBe(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.check).toHaveBeenCalledTimes(1);
  });

  it.each(["failed", "cancelled", "expired", "needs_review", "refunded"] as PaymentState[])("stops at %s even if the server still suggests a poll delay", async (state) => {
    const h = harness([status({ state, pollAfterMs: 3000 })]);
    h.poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.stops).toEqual(["definitive"]);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(h.check).toHaveBeenCalledTimes(1);
  });

  it("keeps polling while pending, then stops when the server says it is final", async () => {
    const h = harness([status(), status(), status({ state: "paid", pollAfterMs: null })]);
    h.poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.check).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(h.check).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(3000);
    expect(h.check).toHaveBeenCalledTimes(3);
    expect(h.stops).toEqual(["definitive"]);
  });

  it("clamps the server's delay between 2s and 15s", async () => {
    const h = harness([status({ pollAfterMs: 1 })]);
    h.poller.start();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(1_900);
    expect(h.check).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(200);
    expect(h.check).toHaveBeenCalledTimes(2);

    const h2 = harness([status({ pollAfterMs: 600_000 })]);
    h2.poller.start();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(15_100);
    expect(h2.check).toHaveBeenCalledTimes(2);
  });

  it("gives up after maxDurationMs — never polls forever", async () => {
    const h = harness([status({ pollAfterMs: 5000 })], { maxDurationMs: 30_000 });
    h.poller.start();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(h.stops).toEqual(["timeout"]);
    expect(h.poller.running).toBe(false);
    const calls = h.check.mock.calls.length;
    expect(calls).toBeLessThanOrEqual(7);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(h.check.mock.calls.length).toBe(calls);
  });

  it("gives up after maxChecks", async () => {
    const h = harness([status({ pollAfterMs: 2000 })], { maxChecks: 4, maxDurationMs: 10 * 60_000 });
    h.poller.start();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(h.check).toHaveBeenCalledTimes(4);
    expect(h.stops).toEqual(["timeout"]);
  });

  it("default ceilings are bounded (3 minutes / 40 checks)", async () => {
    const h = harness([status({ pollAfterMs: 2000 })]);
    h.poller.start();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(h.stops).toEqual(["timeout"]);
    expect(h.check.mock.calls.length).toBeLessThanOrEqual(40);
  });

  it("stops after N consecutive errors, reporting each error", async () => {
    const h = harness([new Error("offline")], { maxConsecutiveErrors: 3 });
    h.poller.start();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(h.check).toHaveBeenCalledTimes(3);
    expect(h.errs).toHaveLength(3);
    expect(h.stops).toEqual(["errors"]);
  });

  it("a success resets the consecutive-error counter", async () => {
    const h = harness([new Error("x"), new Error("x"), status(), new Error("x"), new Error("x"), status({ state: "paid", pollAfterMs: null })], { maxConsecutiveErrors: 3 });
    h.poller.start();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(h.stops).toEqual(["definitive"]);
    expect(h.check).toHaveBeenCalledTimes(6);
  });

  it("never runs two requests at once", async () => {
    let concurrent = 0;
    let maxConcurrent = 0;
    const slow = async () => {
      concurrent++;
      maxConcurrent = Math.max(maxConcurrent, concurrent);
      await new Promise((r) => setTimeout(r, 10_000));
      concurrent--;
      return status({ pollAfterMs: 2000 });
    };
    const h = harness([slow], { maxDurationMs: 120_000 });
    h.poller.start();
    h.poller.checkNow();
    h.poller.checkNow();
    h.poller.start();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(maxConcurrent).toBe(1);
    h.poller.stop();
  });

  it("stop() ends polling and ignores an answer that arrives afterwards", async () => {
    let release!: (s: PublicPaymentStatus) => void;
    const h = harness([() => new Promise<PublicPaymentStatus>((r) => (release = r))]);
    h.poller.start();
    await vi.advanceTimersByTimeAsync(0);
    h.poller.stop();
    expect(h.stops).toEqual(["manual"]);
    release(status({ state: "paid", pollAfterMs: null }));
    await vi.advanceTimersByTimeAsync(0);
    expect(h.seen).toHaveLength(0); // late answer ignored
    expect(h.stops).toEqual(["manual"]); // and no second stop
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.check).toHaveBeenCalledTimes(1);
  });

  it("stop() when not running is a no-op", () => {
    const h = harness([status()]);
    h.poller.stop();
    expect(h.stops).toEqual([]);
  });

  it("checkNow() after a stop starts a fresh bounded round (Check again button)", async () => {
    const h = harness([status({ pollAfterMs: 2000 })], { maxChecks: 2 });
    h.poller.start();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.stops).toEqual(["timeout"]);
    const before = h.check.mock.calls.length;
    h.poller.checkNow();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.check.mock.calls.length).toBeGreaterThan(before);
    expect(h.check.mock.calls.length - before).toBeLessThanOrEqual(2);
    expect(h.stops).toEqual(["timeout", "timeout"]);
  });

  it("checkNow() while running asks immediately instead of waiting for the timer", async () => {
    const h = harness([status({ pollAfterMs: 15_000 })]);
    h.poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.check).toHaveBeenCalledTimes(1);
    h.poller.checkNow();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.check).toHaveBeenCalledTimes(2);
    h.poller.stop();
  });

  it("restart after a definitive stop works", async () => {
    const h = harness([status({ state: "failed", pollAfterMs: null }), status({ state: "paid", pollAfterMs: null })]);
    h.poller.start();
    await vi.advanceTimersByTimeAsync(0);
    h.poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.seen.map((s) => s.state)).toEqual(["failed", "paid"]);
    expect(h.stops).toEqual(["definitive", "definitive"]);
  });

  it("start() twice while running does not double the requests", async () => {
    const h = harness([status({ pollAfterMs: 5000 })]);
    h.poller.start();
    h.poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.check).toHaveBeenCalledTimes(1);
    h.poller.stop();
  });
});

describe("explainFailure — Hubtel's wording becomes advice the customer can act on", () => {
  it.each([
    ["Insufficient funds", /enough funds/],
    ["Customer entered invalid PIN", /PIN/],
    ["USSD session timeout", /timed out/],
    ["Decline - General decline of the card", /card was declined/],
    ["MTN Exception: Account Holder with FRI Not Found", /number couldn't be charged/],
    ["Transaction failed due to an error with the Payment Processor", /network had a problem/],
  ])("%s", (msg, expected) => {
    expect(explainFailure(msg)).toMatch(expected);
  });
  it("falls back to a safe sentence and strips markup", () => {
    expect(explainFailure(null)).toMatch(/unsuccessful/);
    expect(cleanProviderMessage(" <b>Insufficient</b>\nfunds ")).toBe("b Insufficient /b funds");
  });
});
