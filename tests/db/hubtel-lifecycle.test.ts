// Hubtel payment lifecycle — end to end against REAL PostgreSQL.
//
// What is real:   the migrated database (all state-machine rules), and the application code in
//                 src/lib/server/payment-lifecycle.server.ts + hubtel.server.ts.
// What is faked:  Hubtel itself (a scriptable stand-in below) and the e-mail sender.
//                 These tests therefore prove OUR logic, not Hubtel's behaviour: that needs Hubtel Sandbox.
//
// Scenario numbers in the test names (S5, S12 …) match the 23-scenario list in docs/hubtel/TESTING_REPORT.md.
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { callbackToken, loadHubtelConfig } from "../../src/lib/server/hubtel.server";
import { TransportError, type HttpFn } from "../../src/lib/server/hubtel-transport.server";
import {
  getPaymentStatus, handleHubtelCallback, reconcilePayments, retryPayment, startPaymentAttempt, verifyAndApplyPayment,
  type Deps, type RpcClient,
} from "../../src/lib/server/payment-lifecycle.server";
import { PublicError } from "../../src/lib/server/payments.server";
import { createOrder, hasDb, seedCatalogue, setupDb, stockOf, type Fixture, type TestDb } from "./helpers";

const SECRET = "s".repeat(48);
const ENV = { HUBTEL_ENV: "sandbox", HUBTEL_API_ID: "test-id", HUBTEL_API_KEY: "test-key", HUBTEL_COLLECTION_ACCOUNT: "11684", APP_URL: "https://shop.example.test", HUBTEL_CALLBACK_SECRET: SECRET };

// ---------------------------------------------------------------------------------------------------------------
// Fake Hubtel (scriptable) — responses follow the documented shapes
// ---------------------------------------------------------------------------------------------------------------
type Remote = { status: "Paid" | "Unpaid" | "Refunded"; amount?: number; method?: string; clientReference?: string };
let checkoutSeq = 0; // module-level: Hubtel checkout ids are globally unique, even across tests
function makeHubtel() {
  const remote = new Map<string, Remote>();
  const calls = { initiate: [] as Array<Record<string, unknown>>, status: [] as string[] };
  const mode: { statusDown: null | "403" | "401" | "500" | "timeout" | "garbage" | "unknown_status"; initiateDown: null | "500" | "timeout" | "badhost" } = { statusDown: null, initiateDown: null };
  const http: HttpFn = async (url, init) => {
    const u = new URL(url);
    if (init.method === "POST" && u.pathname.endsWith("/items/initiate")) {
      const body = JSON.parse(init.body ?? "{}") as Record<string, unknown>;
      calls.initiate.push({ ...body, __auth: init.headers["Authorization"] });
      if (mode.initiateDown === "timeout") throw new TransportError("timeout", "no response");
      if (mode.initiateDown === "500") return { status: 500, text: "{}" };
      const id = `chk${++checkoutSeq}x${Math.random().toString(16).slice(2, 8)}`;
      const host = mode.initiateDown === "badhost" ? "evil.example.com" : "pay.hubtel.com";
      remote.set(String(body["clientReference"]), { status: "Unpaid" });
      return { status: 200, text: JSON.stringify({ responseCode: "0000", status: "Success", data: { checkoutUrl: `https://${host}/${id}`, checkoutId: id, clientReference: body["clientReference"], message: null } }) };
    }
    const ref = u.searchParams.get("clientReference") ?? "";
    calls.status.push(ref);
    if (mode.statusDown === "timeout") throw new TransportError("timeout", "no response");
    if (mode.statusDown === "403") return { status: 403, text: "" };
    if (mode.statusDown === "401") return { status: 401, text: "" };
    if (mode.statusDown === "500") return { status: 500, text: "oops" };
    if (mode.statusDown === "garbage") return { status: 200, text: "<html>not json</html>" };
    const r = remote.get(ref);
    if (!r) return { status: 404, text: "{}" };
    return {
      status: 200,
      text: JSON.stringify({
        message: "Successful", responseCode: "0000",
        data: { date: new Date().toISOString(), status: mode.statusDown === "unknown_status" ? "Weird" : r.status, transactionId: `txn${ref}`, externalTransactionId: "0000006824852622", paymentMethod: r.method ?? "mobilemoney", clientReference: r.clientReference ?? ref, currencyCode: null, amount: r.amount, charges: 0.5, amountAfterCharges: (r.amount ?? 0) - 0.5, isFulfilled: null },
      }),
    };
  };
  return { http, remote, calls, mode };
}

function pgRpc(pool: pg.Pool): RpcClient {
  return {
    rpc: async (fn, args = {}) => {
      const keys = Object.keys(args);
      const sql = `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`;
      const vals = keys.map((k) => { const v = args[k]; return v !== null && typeof v === "object" ? JSON.stringify(v) : v; });
      const c = await pool.connect();
      try {
        await c.query("begin");
        await c.query("set local role service_role");
        const r = await c.query(sql, vals as unknown[]);
        await c.query("commit");
        return { data: r.rows[0].r, error: null };
      } catch (e) {
        await c.query("rollback").catch(() => undefined);
        const err = e as { message: string; detail?: string; code?: string };
        return { data: null, error: { message: err.message, details: err.detail ?? null, code: err.code } };
      } finally {
        c.release();
      }
    },
  };
}

describe.skipIf(!hasDb)("Hubtel payment lifecycle (real PostgreSQL, simulated Hubtel)", () => {
  let db: TestDb;
  let fx: Fixture;
  let svc: pg.Client;
  let pool: pg.Pool;
  let hubtel: ReturnType<typeof makeHubtel>;
  let emails: string[];
  let deps: Deps;

  beforeAll(async () => {
    db = await setupDb();
    fx = await seedCatalogue(db.su);
    await db.su.query("update public.products set stock = 5000 where id = $1", [fx.products[0].id]); // plenty: many tests buy one
    svc = await db.newClient();
    pool = new pg.Pool({ connectionString: db.url, max: 12 });
  });
  afterAll(async () => {
    await pool?.end();
    await db?.drop();
  });
  beforeEach(() => {
    hubtel = makeHubtel();
    emails = [];
    deps = { admin: pgRpc(pool), http: hubtel.http, config: () => loadHubtelConfig(ENV), afterPaid: async (_a, orderId) => { emails.push(orderId); } };
  });

  // ---- helpers ------------------------------------------------------------------------------------------------
  const newOrder = async (qty = 1) => createOrder(svc, fx.zoneId, [{ product_id: fx.products[0].id, quantity: qty }]);
  /** An order plus a started payment (status 'pending', checkout page issued). */
  const started = async (qty = 1) => {
    const o = await newOrder(qty);
    const s = await startPaymentAttempt({ orderId: o.order_id, orderNumber: o.order_number }, deps);
    return { o, ...s, amountGhs: Number(o.total_amount) };
  };
  const pay = async (ref: string) => (await db.su.query("select * from public.payments where reference = $1", [ref])).rows[0];
  const order = async (id: string) => (await db.su.query("select * from public.orders where id = $1", [id])).rows[0];
  const makeDue = (ref: string) => db.su.query("update public.payments set next_check_at = now() - interval '1 second', check_lease_until = null, last_checked_at = now() - interval '1 minute' where reference = $1", [ref]);
  const endWindow = (ref: string) => db.su.query("update public.payments set expires_at = now() - interval '1 minute' where reference = $1", [ref]);
  const hubtelPays = (ref: string, amount: number, method = "mobilemoney") => hubtel.remote.set(ref, { status: "Paid", amount, method });
  const cbBody = (ref: string, code: string, status: string, extra: Record<string, unknown> = {}, amount = 40) =>
    JSON.stringify({ ResponseCode: code, Status: status, Data: { CheckoutId: "x", ClientReference: ref, Status: status, Amount: amount, Description: "from test", ...extra } });
  const callback = (ref: string, code: string, status: string, over: Partial<{ token: string; raw: string; ip: string | null }> = {}, amount?: number, description?: string) =>
    handleHubtelCallback({ raw: over.raw ?? cbBody(ref, code, status, description ? { Description: description } : {}, amount), token: over.token ?? callbackToken(SECRET, ref), clientIp: over.ip === undefined ? "108.129.40.25" : over.ip }, deps);
  const status = (ref: string, hint?: "cancelled" | "returned") => getPaymentStatus(ref, { hint }, deps);
  const settle = async () => { await new Promise((r) => setTimeout(r, 5)); };

  // ---------------------------------------------------------------------------------------------------------------
  describe("starting a payment", () => {
    it("S19 creates the Hubtel checkout once; asking again reuses it (no second charge session)", async () => {
      const o = await newOrder();
      const a = await startPaymentAttempt({ orderId: o.order_id, orderNumber: o.order_number }, deps);
      const b = await startPaymentAttempt({ orderId: o.order_id, orderNumber: o.order_number }, deps);
      expect(b.reference).toBe(a.reference);
      expect(b.checkoutUrl).toBe(a.checkoutUrl);
      expect(hubtel.calls.initiate).toHaveLength(1);
      expect(a.reference).toMatch(/^PP\d+H[0-9a-f]{12}$/);
      expect(a.reference.length).toBeLessThanOrEqual(32);
      const p = await pay(a.reference);
      expect(p).toMatchObject({ provider: "hubtel", status: "pending", amount_minor: String(Math.round(Number(o.total_amount) * 100)) });
      expect(p.checkout_id).toMatch(/^chk/);
      expect(new Date(p.expires_at).getTime()).toBeGreaterThan(Date.now());
    });

    it("sends Hubtel exactly the documented request, with the amount taken from the database, never from the browser", async () => {
      const s = await started(2);
      const req = hubtel.calls.initiate[0]!;
      expect(req).toMatchObject({ totalAmount: s.amountGhs, merchantAccountNumber: "11684", clientReference: s.reference, description: expect.stringMatching(/^[A-Za-z0-9 ]+$/) });
      expect(req["__auth"]).toBe(`Basic ${Buffer.from("test-id:test-key").toString("base64")}`);
      expect(String(req["callbackUrl"])).toBe(`https://shop.example.test/api/public/webhooks/hubtel/${callbackToken(SECRET, s.reference)}`);
      expect(String(req["returnUrl"])).toBe(`https://shop.example.test/checkout/callback?reference=${s.reference}`);
      expect(String(req["cancellationUrl"])).toBe(`https://shop.example.test/checkout/callback?reference=${s.reference}&cancelled=1`);
    });

    it("a failed or timed-out start closes that attempt, tells the customer plainly, and a retry works with a NEW reference", async () => {
      const o = await newOrder();
      hubtel.mode.initiateDown = "timeout";
      await expect(startPaymentAttempt({ orderId: o.order_id, orderNumber: o.order_number }, deps)).rejects.toMatchObject({ code: "upstream" });
      const failed = (await db.su.query("select * from public.payments where order_id = $1", [o.order_id])).rows;
      expect(failed).toHaveLength(1);
      expect(failed[0]).toMatchObject({ status: "failed", failure_reason: "init_timeout" });
      hubtel.mode.initiateDown = null;
      const ok = await startPaymentAttempt({ orderId: o.order_id, orderNumber: o.order_number }, deps);
      expect(ok.reference).not.toBe(failed[0].reference);
      expect((await db.su.query("select count(*)::int n from public.orders where id = $1", [o.order_id])).rows[0].n).toBe(1);
    });

    it("refuses a checkout address that is not a hubtel.com https page (open-redirect protection)", async () => {
      const o = await newOrder();
      hubtel.mode.initiateDown = "badhost";
      await expect(startPaymentAttempt({ orderId: o.order_id, orderNumber: o.order_number }, deps)).rejects.toBeInstanceOf(PublicError);
      expect((await db.su.query("select status from public.payments where order_id = $1", [o.order_id])).rows[0].status).toBe("failed");
    });

    it("fails closed when Hubtel is not configured", async () => {
      const o = await newOrder();
      await expect(startPaymentAttempt({ orderId: o.order_id, orderNumber: o.order_number }, { ...deps, config: () => loadHubtelConfig({ ...ENV, HUBTEL_API_KEY: "" }) })).rejects.toMatchObject({ code: "not_configured" });
      expect((await db.su.query("select count(*)::int n from public.payments where order_id = $1", [o.order_id])).rows[0].n).toBe(0);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe("successful payments", () => {
    it("S1 Mobile Money: Hubtel says Paid → order paid, stock down once, one e-mail, tracking code shown", async () => {
      const before = await stockOf(db.su, fx.products[0].id);
      const s = await started();
      hubtelPays(s.reference, s.amountGhs, "mobilemoney");
      const st = await status(s.reference, "returned");
      expect(st).toMatchObject({ state: "paid", verification: "ok", pollAfterMs: null, canRetry: false });
      expect(st!.trackingCode).toMatch(/^PP-\d+-/);
      expect(await stockOf(db.su, fx.products[0].id)).toBe(before - 1);
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "paid" });
      expect(await pay(s.reference)).toMatchObject({ status: "success", channel: "mobilemoney", last_provider_status: "Paid", provider_transaction_id: `txn${s.reference}` });
      expect(emails).toEqual([s.o.order_id]);
    });

    it("S2 bank card: same path, channel recorded as reported by Hubtel (simulated — real card needs Sandbox)", async () => {
      const s = await started();
      hubtelPays(s.reference, s.amountGhs, "card");
      expect((await status(s.reference))!.state).toBe("paid");
      expect((await pay(s.reference)).channel).toBe("card");
    });

    it("a browser that says 'paid' proves nothing: with Hubtel still Unpaid, a return from checkout stays pending", async () => {
      const s = await started();
      const st = await status(s.reference, "returned");
      expect(st).toMatchObject({ state: "pending", verification: "ok" });
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "pending" });
    });

    it("S14 Unpaid at first, Paid a little later → ends up paid", async () => {
      const s = await started();
      expect((await status(s.reference))!.state).toBe("pending");
      await db.su.query("update public.payments set last_checked_at = now() - interval '1 minute' where reference = $1", [s.reference]);
      hubtelPays(s.reference, s.amountGhs);
      expect((await status(s.reference))!.state).toBe("paid");
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe("failures", () => {
    it.each([
      ["S3 failed payment", "Failed at the network"],
      ["S4 insufficient funds", "Insufficient funds"],
      ["S6 customer declines on the phone", "Transaction declined by customer"],
    ])("%s: callback 2001 + status check Unpaid → failed (order failed, retry offered, Hubtel's wording kept)", async (_n, text) => {
      const s = await started();
      const res = await callback(s.reference, "2001", "Failed", {}, s.amountGhs, text);
      expect(res).toMatchObject({ status: 200, body: { received: true, verified: true } });
      const st = (await status(s.reference))!;
      expect(st).toMatchObject({ state: "failed", canRetry: true, pollAfterMs: null });
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "failed" });
      const p = await pay(s.reference);
      expect(p).toMatchObject({ status: "failed", last_callback_code: "2001", gateway_response: text });
    });

    it("a 2001 callback is only believed together with Hubtel's own 'Unpaid'; if Hubtel says Paid, the payment is paid", async () => {
      const s = await started();
      hubtelPays(s.reference, s.amountGhs);
      await callback(s.reference, "2001", "Failed");
      expect((await pay(s.reference)).status).toBe("success");
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "paid" });
    });

    it("an unrecognised callback code is NOT treated as a failure", async () => {
      const s = await started();
      await callback(s.reference, "9999", "Mystery");
      expect((await pay(s.reference)).status).toBe("pending");
    });

    it("S17 amount mismatch: paid amount differs → held for review, order NOT paid, stock untouched", async () => {
      const before = await stockOf(db.su, fx.products[0].id);
      const s = await started();
      hubtelPays(s.reference, s.amountGhs - 1);
      const st = await status(s.reference);
      expect(st!.state).toBe("needs_review");
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "review", requires_review: true });
      expect(await stockOf(db.su, fx.products[0].id)).toBe(before);
      expect(emails).toHaveLength(0);
    });

    it("S18 reference mismatch: Hubtel answers for another reference → treated as unverifiable, nothing changes", async () => {
      const s = await started();
      hubtel.remote.set(s.reference, { status: "Paid", amount: s.amountGhs, clientReference: "PP1H000000000000" });
      const v = await verifyAndApplyPayment(s.reference, { source: "customer" }, deps);
      expect(v).toMatchObject({ outcome: "unavailable", reason: "reference_mismatch" });
      expect((await pay(s.reference)).status).toBe("pending");
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe("cancellation (the 'stuck on Confirming payment' problem)", () => {
    it("S5 customer cancels on Hubtel: they return, Hubtel confirms nothing was paid → 'cancelled' on the FIRST check, spinner over", async () => {
      const s = await started();
      const st = (await status(s.reference, "cancelled"))!;
      expect(st).toMatchObject({ state: "cancelled", canRetry: true, pollAfterMs: null, cancelRequested: false });
      const p = await pay(s.reference);
      expect(p).toMatchObject({ status: "cancelled" });
      expect(p.cancel_signalled_at).not.toBeNull();
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "pending" }); // order stays payable
    });

    it("the cancel link alone is not proof: if Hubtel says Paid, the customer is shown PAID, not cancelled", async () => {
      const s = await started();
      hubtelPays(s.reference, s.amountGhs);
      expect((await status(s.reference, "cancelled"))!.state).toBe("paid");
    });

    it("cancel link + Hubtel unreachable: NOT declared cancelled, but not left spinning either — it says 'confirming', then resolves when Hubtel is back", async () => {
      const s = await started();
      hubtel.mode.statusDown = "403";
      const st = (await status(s.reference, "cancelled"))!;
      expect(st).toMatchObject({ state: "pending", verification: "unavailable", cancelRequested: true });
      expect(st.pollAfterMs).toBeGreaterThan(0); // the poller bounds this; see src/test/payment-state.test.ts
      expect((await pay(s.reference)).status).toBe("pending");
      hubtel.mode.statusDown = null;
      await db.su.query("update public.payments set last_checked_at = now() - interval '1 minute' where reference = $1", [s.reference]);
      expect((await status(s.reference))!.state).toBe("cancelled");
    });

    it("S21 cancelled, then a delayed callback arrives: a stale 'pending' / 'success' claim cannot revive it; only Hubtel saying Paid can", async () => {
      const s = await started();
      await status(s.reference, "cancelled");
      expect((await pay(s.reference)).status).toBe("cancelled");
      // delayed success-looking callback, but Hubtel still says Unpaid:
      await callback(s.reference, "0000", "Success");
      expect((await pay(s.reference)).status).toBe("cancelled");
      // the database itself also refuses to move it backwards:
      const r = await deps.admin!.rpc("apply_payment_result", { p_reference: s.reference, p_provider_status: "pending", p_paid_amount_minor: null, p_currency: null, p_provider_txn_id: null, p_channel: null, p_gateway_response: null, p_paid_at: null });
      expect(r.data).toMatchObject({ outcome: "stale" });
      expect((await pay(s.reference)).status).toBe("cancelled");
      // …but if the customer really did pay afterwards, the money wins:
      hubtelPays(s.reference, s.amountGhs);
      await callback(s.reference, "0000", "Success");
      expect((await pay(s.reference)).status).toBe("success");
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "paid" });
    });

    it("S23 retry after cancel: a NEW attempt for the SAME order (no duplicate order), and it can succeed", async () => {
      const s = await started();
      await status(s.reference, "cancelled");
      const retry = await retryPayment(s.reference, deps);
      expect(retry.reference).not.toBe(s.reference);
      expect(retry.orderNumber).toBe(s.o.order_number);
      expect((await db.su.query("select count(*)::int n from public.payments where order_id = $1", [s.o.order_id])).rows[0].n).toBe(2);
      expect((await pay(s.reference)).status).toBe("cancelled"); // history kept
      hubtelPays(retry.reference, s.amountGhs);
      expect((await status(retry.reference))!.state).toBe("paid");
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "paid" });
      expect(emails).toEqual([s.o.order_id]);
    });

    it("S23 retry after failure works the same way", async () => {
      const s = await started();
      await callback(s.reference, "2001", "Failed");
      const retry = await retryPayment(s.reference, deps);
      expect(retry.reference).not.toBe(s.reference);
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "pending" });
    });

    it("never charges twice: if the 'cancelled' attempt was in fact paid, retry is refused with 'already paid'", async () => {
      const s = await started();
      await status(s.reference, "cancelled");
      hubtelPays(s.reference, s.amountGhs); // customer paid after all (e.g. USSD prompt approved late)
      await expect(retryPayment(s.reference, deps)).rejects.toMatchObject({ code: "already_paid" });
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "paid" });
    });

    it("retry is blocked while an attempt inside its window cannot be verified (no charging blind)", async () => {
      const s = await started();
      hubtel.mode.statusDown = "403";
      await expect(retryPayment(s.reference, deps)).rejects.toMatchObject({ code: "verification_unavailable" });
      expect(hubtel.calls.initiate).toHaveLength(1);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe("abandoned, expired and missing-callback payments", () => {
    it("S10 customer returns without finishing: stays honestly PENDING (not failed, not cancelled) while the window is open", async () => {
      const s = await started();
      const st = (await status(s.reference, "returned"))!;
      expect(st).toMatchObject({ state: "pending", verification: "ok", cancelRequested: false });
      expect((await pay(s.reference)).returned_at).not.toBeNull();
    });

    it("S7 payment window ends with Hubtel still saying Unpaid → EXPIRED (a timer alone never fails it earlier)", async () => {
      const s = await started();
      expect((await status(s.reference))!.state).toBe("pending");
      await endWindow(s.reference);
      await db.su.query("update public.payments set last_checked_at = now() - interval '1 minute' where reference = $1", [s.reference]);
      const st = (await status(s.reference))!;
      expect(st).toMatchObject({ state: "expired", canRetry: true, pollAfterMs: null });
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "pending" });
    });

    it("expired but verification unavailable → NOT expired (we don't guess); stays pending + 'cannot confirm'", async () => {
      const s = await started();
      await endWindow(s.reference);
      hubtel.mode.statusDown = "timeout";
      expect(await status(s.reference)).toMatchObject({ state: "pending", verification: "unavailable" });
    });

    it("S8/S9 customer starts, then closes the browser and never returns: the background job closes it as expired after the window", async () => {
      const s = await started();
      await makeDue(s.reference);
      const early = await reconcilePayments({}, deps);
      expect(early).toMatchObject({ claimed: 1, stillUnpaid: 1 });
      expect((await pay(s.reference)).status).toBe("pending"); // still inside the window: left alone
      await endWindow(s.reference);
      await makeDue(s.reference);
      const late = await reconcilePayments({}, deps);
      expect(late).toMatchObject({ claimed: 1, closed: 1 });
      expect((await pay(s.reference)).status).toBe("expired");
    });

    it("S12 callback NEVER arrives and the customer never returns: the background job still finds the payment and settles it", async () => {
      const before = await stockOf(db.su, fx.products[0].id);
      const s = await started();
      hubtelPays(s.reference, s.amountGhs);
      await makeDue(s.reference);
      const run = await reconcilePayments({}, deps);
      expect(run).toMatchObject({ claimed: 1, paid: 1 });
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "paid" });
      expect(await stockOf(db.su, fx.products[0].id)).toBe(before - 1);
      expect(emails).toEqual([s.o.order_id]);
    });

    it("S11 callback delayed: customer sees 'pending'; when the callback finally lands the payment completes", async () => {
      const s = await started();
      expect((await status(s.reference, "returned"))!.state).toBe("pending");
      hubtelPays(s.reference, s.amountGhs);
      const res = await callback(s.reference, "0000", "Success");
      expect(res.body).toMatchObject({ received: true, verified: true, outcome: "paid" });
      expect((await pay(s.reference)).status).toBe("success");
    });

    it("S13 payment remains pending across many checks: no state change, checks are recorded, schedule backs off", async () => {
      const s = await started();
      for (let i = 0; i < 4; i++) {
        await makeDue(s.reference);
        await reconcilePayments({}, deps);
      }
      const p = await pay(s.reference);
      expect(p.status).toBe("pending");
      expect(p.check_count).toBe(4);
      expect(p.last_provider_status).toBe("Unpaid");
      expect(p.next_check_at).not.toBeNull();
    });

    it("a late payment on an EXPIRED attempt is still honoured (money was taken)", async () => {
      const s = await started();
      await endWindow(s.reference);
      await makeDue(s.reference);
      await reconcilePayments({}, deps);
      expect((await pay(s.reference)).status).toBe("expired");
      hubtelPays(s.reference, s.amountGhs);
      await makeDue(s.reference);
      const run = await reconcilePayments({}, deps);
      expect(run.paid).toBe(1);
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "paid" });
    });

    it("a payment created but never given a checkout page (server died mid-start) is closed, not left waiting", async () => {
      const o = await newOrder();
      const begin = await deps.admin!.rpc("begin_payment_attempt", { p_order_id: o.order_id, p_reference: "PP999H0123456789ab" });
      expect(begin.error).toBeNull();
      await db.su.query("update public.payments set created_at = now() - interval '10 minutes' where reference = 'PP999H0123456789ab'");
      await makeDue("PP999H0123456789ab");
      const run = await reconcilePayments({}, deps);
      expect(run.abandonedUninitiated).toBe(1);
      expect((await pay("PP999H0123456789ab")).status).toBe("failed");
    });

    it("two overlapping background runs never check the same payment twice (leasing)", async () => {
      const refs: string[] = [];
      for (let i = 0; i < 4; i++) refs.push((await started()).reference);
      for (const r of refs) await makeDue(r);
      hubtel.calls.status.length = 0;
      const [a, b] = await Promise.all([reconcilePayments({ limit: 10 }, deps), reconcilePayments({ limit: 10 }, deps)]);
      expect(a.claimed + b.claimed).toBe(4);
      expect(new Set(hubtel.calls.status).size).toBe(hubtel.calls.status.length);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe("verification trouble is reported, never hidden and never guessed", () => {
    it.each([["403", "ip_blocked"], ["401", "auth"], ["500", "upstream"], ["timeout", "timeout"], ["garbage", "bad_response"], ["unknown_status", "bad_response"]] as const)(
      "Hubtel %s → 'cannot verify' (%s); state unchanged; failure counted with growing back-off",
      async (mode, reason) => {
        const s = await started();
        hubtel.mode.statusDown = mode;
        const v = await verifyAndApplyPayment(s.reference, { source: "customer" }, deps);
        expect(v).toMatchObject({ outcome: "unavailable", reason });
        const p = await pay(s.reference);
        expect(p.status).toBe("pending");
        expect(p.check_failures).toBe(1);
        expect(p.last_check_error).toContain(reason);
        const st = await status(s.reference);
        expect(st).toMatchObject({ state: "pending", verification: "unavailable" });
        expect(await order(s.o.order_id)).toMatchObject({ payment_status: "pending" });
      },
    );

    it("rapid repeat checks from a busy browser are throttled: Hubtel is asked once", async () => {
      const s = await started();
      hubtel.calls.status.length = 0;
      await Promise.all([status(s.reference), status(s.reference), status(s.reference)]);
      await status(s.reference);
      expect(hubtel.calls.status.length).toBe(1);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe("callbacks", () => {
    it("S15 duplicate callback: processed once, stock and e-mail once, second reported as duplicate", async () => {
      const before = await stockOf(db.su, fx.products[0].id);
      const s = await started();
      hubtelPays(s.reference, s.amountGhs);
      const first = await callback(s.reference, "0000", "Success");
      const second = await callback(s.reference, "0000", "Success");
      expect(first.body).toMatchObject({ received: true, verified: true });
      expect(second.body).toMatchObject({ received: true, duplicate: true });
      expect(await stockOf(db.su, fx.products[0].id)).toBe(before - 1);
      expect(emails).toHaveLength(1);
      const ledger = await db.su.query("select provider, event_type, processing_status from public.payment_events where reference = $1 order by id", [s.reference]);
      expect(ledger.rows.filter((r) => r.event_type === "online_checkout_callback")).toEqual([{ provider: "hubtel", event_type: "online_checkout_callback", processing_status: "processed" }]);
    });

    it("S16 invalid callbacks: wrong token → 401 and NOTHING is written; garbage and unknown references are ignored safely", async () => {
      const s = await started();
      hubtelPays(s.reference, s.amountGhs);
      const bad = await callback(s.reference, "0000", "Success", { token: "0".repeat(40) });
      expect(bad.status).toBe(401);
      expect((await callback(s.reference, "0000", "Success", { token: "" })).status).toBe(401);
      expect((await pay(s.reference)).status).toBe("pending");
      expect((await db.su.query("select count(*)::int n from public.payment_events where reference = $1", [s.reference])).rows[0].n).toBe(0);
      expect((await callback(s.reference, "", "", { raw: "not json" })).body).toMatchObject({ ignored: "unparseable" });
      expect((await callback(s.reference, "", "", { raw: JSON.stringify({ hello: "world" }) })).body).toMatchObject({ ignored: "no_valid_reference" });
      const ghost = "PP7H0123456789ab";
      expect((await callback(ghost, "0000", "Success")).body).toMatchObject({ ignored: "unknown_reference" });
    });

    it("a callback claiming 'paid' for an unpaid transaction changes nothing (a fake callback cannot create a sale)", async () => {
      const s = await started();
      const res = await callback(s.reference, "0000", "Success", {}, 0.01);
      expect(res.status).toBe(200);
      expect((await pay(s.reference)).status).toBe("pending");
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "pending" });
    });

    it("callback while Hubtel cannot be reached: saved, retryable, and the background job picks it up", async () => {
      const s = await started();
      hubtelPays(s.reference, s.amountGhs);
      hubtel.mode.statusDown = "403";
      const res = await callback(s.reference, "0000", "Success");
      expect(res).toMatchObject({ status: 200, body: { received: true, verified: false } });
      const ev = (await db.su.query("select processing_status from public.payment_events where reference = $1 and event_type = 'online_checkout_callback'", [s.reference])).rows[0];
      expect(ev.processing_status).toBe("failed");
      expect((await pay(s.reference)).next_check_at).not.toBeNull();
      hubtel.mode.statusDown = null;
      await makeDue(s.reference);
      expect((await reconcilePayments({}, deps)).paid).toBe(1);
      // Hubtel's own retry of the same callback is then accepted as already handled
      expect((await callback(s.reference, "0000", "Success")).body).toMatchObject({ received: true });
    });

    it("optional source-IP enforcement refuses other addresses (and logs, but accepts, when not enforced)", async () => {
      const s = await started();
      const enforced: Deps = { ...deps, config: () => loadHubtelConfig({ ...ENV, HUBTEL_ENFORCE_CALLBACK_IP: "true" }) };
      const r = await handleHubtelCallback({ raw: cbBody(s.reference, "0000", "Success"), token: callbackToken(SECRET, s.reference), clientIp: "203.0.113.9" }, enforced);
      expect(r.status).toBe(403);
      const ok = await handleHubtelCallback({ raw: cbBody(s.reference, "0000", "Success"), token: callbackToken(SECRET, s.reference), clientIp: "108.129.40.25" }, enforced);
      expect(ok.status).toBe(200);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe("money can never go backwards", () => {
    it("S20 success followed by a late failure notice: stays paid (callback path AND direct database call)", async () => {
      const s = await started();
      hubtelPays(s.reference, s.amountGhs);
      await status(s.reference);
      const before = await pay(s.reference);
      const late = await callback(s.reference, "2001", "Failed");
      expect(late.status).toBe(200);
      for (const st of ["failed", "cancelled", "expired", "abandoned", "pending"]) {
        const r = await deps.admin!.rpc("apply_payment_result", { p_reference: s.reference, p_provider_status: st, p_paid_amount_minor: null, p_currency: null, p_provider_txn_id: null, p_channel: null, p_gateway_response: "late", p_paid_at: null });
        expect(r.data, st).toMatchObject({ outcome: "already_success", transitioned: false });
      }
      const after = await pay(s.reference);
      expect(after.status).toBe("success");
      expect(after.paid_at).toEqual(before.paid_at);
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "paid" });
    });

    it("a payment under review never slides back to 'pending' because of a late notice", async () => {
      const s = await started();
      hubtelPays(s.reference, s.amountGhs + 5);
      await status(s.reference);
      expect((await pay(s.reference)).status).toBe("review");
      const r = await deps.admin!.rpc("apply_payment_result", { p_reference: s.reference, p_provider_status: "pending", p_paid_amount_minor: null, p_currency: null, p_provider_txn_id: null, p_channel: null, p_gateway_response: null, p_paid_at: null });
      expect(r.data).toMatchObject({ outcome: "stale" });
      expect((await pay(s.reference)).status).toBe("review");
    });

    it("S22 two attempts for one order both paid → the second is flagged as a duplicate charge for refund; order stays paid once", async () => {
      const s = await started();
      await status(s.reference, "cancelled");
      const second = await retryPayment(s.reference, deps);
      hubtelPays(second.reference, s.amountGhs);
      await status(second.reference);
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "paid" });
      hubtelPays(s.reference, s.amountGhs); // the first (cancelled) session was ALSO paid
      await makeDue(s.reference);
      await reconcilePayments({}, deps);
      expect(await pay(s.reference)).toMatchObject({ status: "review", failure_reason: "duplicate_payment" });
      expect(await order(s.o.order_id)).toMatchObject({ payment_status: "paid", requires_review: true });
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe("safety and history", () => {
    it("new Paystack payments can no longer be created, but history is still readable and is never sent to Hubtel", async () => {
      const o = await newOrder();
      await expect(db.su.query("insert into public.payments (order_id, provider, reference, status, amount_minor) values ($1,'paystack','PP-1-aaaaaaaaaaaa','pending',100)", [o.order_id])).rejects.toMatchObject({ message: "PROVIDER_RETIRED" });
      // a historical row, inserted the way the old system would have (triggers bypassed for the fixture only)
      const c = await db.newClient();
      await c.query("set session_replication_role = replica");
      await c.query("insert into public.payments (order_id, provider, reference, status, amount_minor, authorization_url) values ($1,'paystack','PP-1-aaaaaaaaaaaa','pending',4000,'https://checkout.paystack.com/x')", [o.order_id]);
      hubtel.calls.status.length = 0;
      const st = (await status("PP-1-aaaaaaaaaaaa"))!;
      expect(st).toMatchObject({ state: "pending", legacy: true, pollAfterMs: null });
      expect(hubtel.calls.status).toHaveLength(0);
      // starting a fresh payment closes the old Paystack attempt (kept as history) and uses Hubtel
      const fresh = await startPaymentAttempt({ orderId: o.order_id, orderNumber: o.order_number }, deps);
      expect(fresh.reference).toMatch(/^PP\d+H/);
      expect(await pay("PP-1-aaaaaaaaaaaa")).toMatchObject({ provider: "paystack", status: "abandoned", failure_reason: "provider_retired_paystack" });
    });

    it("a payment link for a reference that does not exist is simply 'not found'", async () => {
      expect(await status("PP12345H0123456789ab")).toBeNull();
    });

    it("the public status carries no personal data", async () => {
      const s = await started();
      const st = (await status(s.reference))!;
      expect(Object.keys(st).sort()).toEqual(["ageSeconds", "amount", "cancelRequested", "canRetry", "currency", "legacy", "orderNumber", "pollAfterMs", "reference", "state", "trackingCode", "verification"].sort());
    });

    it("HUBTEL sandbox certification helper reflects only verified payments", async () => {
      const { certificationLookup } = await import("../../src/lib/server/payment-lifecycle.server");
      const s = await started();
      expect(await certificationLookup(s.reference, deps)).toEqual({ fulfilments: 0, status: "pending" });
      hubtelPays(s.reference, s.amountGhs);
      await status(s.reference);
      await settle();
      expect(await certificationLookup(s.reference, deps)).toEqual({ fulfilments: 1, status: "paid" });
    });
  });
});
