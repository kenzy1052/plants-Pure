import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_CALLBACK_IPS,
  HUBTEL_REFERENCE,
  HubtelConfigError,
  HubtelError,
  callbackToken,
  checkTransactionStatus,
  decideFromStatusCheck,
  fromHubtelAmount,
  initiateCheckout,
  loadHubtelConfig,
  newPaymentReference,
  parseCallback,
  paymentUrls,
  safeDescription,
  toHubtelAmount,
  verifyCallbackToken,
  type HubtelConfig,
  type Signals,
} from "@/lib/server/hubtel.server";
import { TransportError, type HttpFn } from "@/lib/server/hubtel-transport.server";

const SECRET = "s".repeat(40);
const API_KEY = "KEY-super-secret-123";
const API_ID = "ID-abc-987";

const ENV = {
  HUBTEL_ENV: "sandbox",
  HUBTEL_API_ID: API_ID,
  HUBTEL_API_KEY: API_KEY,
  HUBTEL_COLLECTION_ACCOUNT: "11684",
  APP_URL: "https://shop.example.com/",
  HUBTEL_CALLBACK_SECRET: SECRET,
};

const cfg = (over: Record<string, string | undefined> = {}): HubtelConfig => loadHubtelConfig({ ...ENV, ...over });
const REF = "PP12H0123456789ab";

describe("loadHubtelConfig", () => {
  it("lists every missing variable by name", () => {
    try {
      loadHubtelConfig({});
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(HubtelConfigError);
      const missing = (e as HubtelConfigError).missing.join(" | ");
      for (const k of ["HUBTEL_ENV", "HUBTEL_API_ID", "HUBTEL_API_KEY", "HUBTEL_COLLECTION_ACCOUNT", "APP_URL", "HUBTEL_CALLBACK_SECRET"]) expect(missing).toContain(k);
    }
  });

  it("treats blank/whitespace values as missing", () => {
    expect(() => cfg({ HUBTEL_API_KEY: "   " })).toThrow(/HUBTEL_API_KEY/);
  });

  it("rejects an unknown HUBTEL_ENV", () => {
    expect(() => cfg({ HUBTEL_ENV: "live" })).toThrow(/HUBTEL_ENV/);
  });

  it("requires a callback secret of at least 32 characters", () => {
    expect(() => cfg({ HUBTEL_CALLBACK_SECRET: "x".repeat(31) })).toThrow(/HUBTEL_CALLBACK_SECRET/);
    expect(() => cfg({ HUBTEL_CALLBACK_SECRET: "x".repeat(32) })).not.toThrow();
  });

  it("APP_URL must be https (localhost http allowed for development only)", () => {
    expect(() => cfg({ APP_URL: "http://shop.example.com" })).toThrow(/APP_URL/);
    expect(() => cfg({ APP_URL: "not a url" })).toThrow(/APP_URL/);
    expect(() => cfg({ APP_URL: "ftp://shop.example.com" })).toThrow(/APP_URL/);
    expect(() => cfg({ APP_URL: "http://localhost:3000" })).not.toThrow();
    expect(() => cfg({ APP_URL: "http://127.0.0.1:3000" })).not.toThrow();
  });

  it("strips the trailing slash from APP_URL", () => {
    expect(cfg().appUrl).toBe("https://shop.example.com");
  });

  it("proxy must be https:// with credentials and a long password (http:// only for localhost)", () => {
    const pw = "p".repeat(24);
    expect(() => cfg({ HUBTEL_HTTP_PROXY_URL: `http://u:${pw}@proxy.example.com:3128` })).toThrow(/https/);
    expect(() => cfg({ HUBTEL_HTTP_PROXY_URL: "socks5://x" })).toThrow(/HUBTEL_HTTP_PROXY_URL/);
    expect(() => cfg({ HUBTEL_HTTP_PROXY_URL: "https://proxy.example.com:3128" })).toThrow(/user name/);
    expect(() => cfg({ HUBTEL_HTTP_PROXY_URL: "https://u:short@proxy.example.com:3128" })).toThrow(/24 characters/);
    expect(cfg({ HUBTEL_HTTP_PROXY_URL: `https://u:${pw}@proxy.example.com:3128` }).proxyUrl).toBe(`https://u:${pw}@proxy.example.com:3128`);
    expect(cfg({ HUBTEL_HTTP_PROXY_URL: "http://127.0.0.1:3128" }).proxyUrl).toBe("http://127.0.0.1:3128");
    expect(cfg().proxyUrl).toBeNull();
  });

  it("sandbox vs production base URLs", () => {
    const sb = cfg();
    expect(sb.env).toBe("sandbox");
    expect(sb.checkoutBaseUrl).toBe("https://developers.hubtel.com/sandbox/v1/payproxyapi");
    expect(sb.statusBaseUrl).toBe("https://developers.hubtel.com/sandbox/v1/api-txnstatus");
    const prod = cfg({ HUBTEL_ENV: "production" });
    expect(prod.env).toBe("production");
    expect(prod.checkoutBaseUrl).toBe("https://payproxyapi.hubtel.com");
    expect(prod.statusBaseUrl).toBe("https://api-txnstatus.hubtel.com");
  });

  it("HUBTEL_ENV is case-insensitive", () => {
    expect(cfg({ HUBTEL_ENV: " Production " }).env).toBe("production");
  });

  it("base URL overrides win and lose their trailing slash", () => {
    const c = cfg({ HUBTEL_CHECKOUT_BASE_URL: "https://relay.example.com/pay/", HUBTEL_STATUS_BASE_URL: "https://relay.example.com/st//" });
    expect(c.checkoutBaseUrl).toBe("https://relay.example.com/pay");
    expect(c.statusBaseUrl).toBe("https://relay.example.com/st");
  });

  it("callback IP list defaults to Hubtel's documented address; enforcement is off unless 'true'", () => {
    expect(cfg().callbackIps).toEqual(DEFAULT_CALLBACK_IPS);
    expect(cfg().enforceCallbackIp).toBe(false);
    expect(cfg({ HUBTEL_ENFORCE_CALLBACK_IP: "TRUE" }).enforceCallbackIp).toBe(true);
    expect(cfg({ HUBTEL_ENFORCE_CALLBACK_IP: "yes" }).enforceCallbackIp).toBe(false);
    expect(cfg({ HUBTEL_CALLBACK_IPS: "1.1.1.1, 2.2.2.2 ,," }).callbackIps).toEqual(["1.1.1.1", "2.2.2.2"]);
  });

  it("the error message never contains a secret value", () => {
    try {
      cfg({ HUBTEL_ENV: "bad" });
    } catch (e) {
      const m = (e as Error).message;
      expect(m).not.toContain(API_KEY);
      expect(m).not.toContain(SECRET);
    }
  });
});

describe("references", () => {
  it("newPaymentReference is alphanumeric, ≤32 chars, matches our pattern, and unique", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const r = newPaymentReference(12345);
      expect(r.length).toBeLessThanOrEqual(32);
      expect(r).toMatch(/^[A-Za-z0-9]+$/);
      expect(HUBTEL_REFERENCE.test(r)).toBe(true);
      seen.add(r);
    }
    expect(seen.size).toBe(200);
  });

  it("rejects an invalid order number", () => {
    for (const n of [0, -1, 1.5, NaN, 10_000_000_000]) expect(() => newPaymentReference(n)).toThrow(RangeError);
  });
});

describe("callback token", () => {
  it("is deterministic, 40 hex chars, and depends on both secret and reference", () => {
    const t = callbackToken(SECRET, REF);
    expect(t).toMatch(/^[0-9a-f]{40}$/);
    expect(callbackToken(SECRET, REF)).toBe(t);
    expect(callbackToken(SECRET, "PP13H0123456789ab")).not.toBe(t);
    expect(callbackToken("t".repeat(40), REF)).not.toBe(t);
  });

  it("verifyCallbackToken accepts only the right token", () => {
    const t = callbackToken(SECRET, REF);
    expect(verifyCallbackToken(SECRET, REF, t)).toBe(true);
    expect(verifyCallbackToken(SECRET, REF, t.slice(0, 39) + (t.endsWith("0") ? "1" : "0"))).toBe(false);
    expect(verifyCallbackToken(SECRET, REF, t.slice(0, 20))).toBe(false);
    expect(verifyCallbackToken(SECRET, REF, t + "0")).toBe(false);
    expect(verifyCallbackToken(SECRET, "PP13H0123456789ab", t)).toBe(false);
    expect(verifyCallbackToken("", REF, t)).toBe(false);
    expect(verifyCallbackToken(SECRET, "", t)).toBe(false);
    expect(verifyCallbackToken(SECRET, REF, "")).toBe(false);
  });
});

describe("amounts", () => {
  it("toHubtelAmount converts pesewas to GHS with at most 2 decimals", () => {
    expect(toHubtelAmount(100)).toBe(1);
    expect(toHubtelAmount(50)).toBe(0.5);
    expect(toHubtelAmount(57)).toBe(0.57);
    expect(toHubtelAmount(1999)).toBe(19.99);
    expect(toHubtelAmount(12_345_67)).toBe(12345.67);
  });

  it("toHubtelAmount refuses zero, negatives and fractions of a pesewa", () => {
    for (const v of [0, -5, 1.5, NaN, Infinity]) expect(() => toHubtelAmount(v)).toThrow(RangeError);
  });

  it("fromHubtelAmount avoids float errors (0.57 × 100 = 56.99999…)", () => {
    expect(0.57 * 100).not.toBe(57); // the trap
    expect(fromHubtelAmount(0.57)).toBe(57);
    expect(fromHubtelAmount(1.15)).toBe(115);
    expect(fromHubtelAmount("19.99")).toBe(1999);
    expect(fromHubtelAmount(0)).toBe(0);
  });

  it("fromHubtelAmount returns null for anything unusable", () => {
    for (const v of [undefined, null, "abc", NaN, Infinity, -1, {}, [], true]) expect(fromHubtelAmount(v)).toBeNull();
  });

  it("round trip for many amounts", () => {
    for (let m = 1; m < 5000; m += 7) expect(fromHubtelAmount(toHubtelAmount(m))).toBe(m);
  });
});

describe("safeDescription / paymentUrls", () => {
  it("safeDescription has only letters, digits and spaces", () => {
    expect(safeDescription(42)).toBe("Plants and Pure order 42");
    expect(safeDescription(42)).toMatch(/^[A-Za-z0-9 ]+$/);
  });

  it("paymentUrls builds callback/return/cancel from APP_URL with the per-payment token", () => {
    const u = paymentUrls(cfg(), REF);
    expect(u.callbackUrl).toBe(`https://shop.example.com/api/public/webhooks/hubtel/${callbackToken(SECRET, REF)}`);
    expect(u.returnUrl).toBe(`https://shop.example.com/checkout/callback?reference=${REF}`);
    expect(u.cancellationUrl).toBe(`https://shop.example.com/checkout/callback?reference=${REF}&cancelled=1`);
    expect(u.returnUrl).not.toContain("cancelled");
    expect(u.callbackUrl).not.toContain(SECRET);
  });
});

describe("parseCallback", () => {
  const body = (code: unknown, status: string | null = "Success", extra: Record<string, unknown> = {}) => ({
    ResponseCode: code,
    Status: status,
    Data: { CheckoutId: "chk1", SalesInvoiceId: "inv1", ClientReference: REF, Status: status, Amount: 12.5, Description: "The Hubtel Order", ...extra },
  });

  it("0000 + Success = success claim, with reference, checkout id and amount in pesewas", () => {
    const p = parseCallback(body("0000"))!;
    expect(p.claim).toBe("success");
    expect(p.reference).toBe(REF);
    expect(p.checkoutId).toBe("chk1");
    expect(p.amountMinor).toBe(1250);
    expect(p.responseCode).toBe("0000");
  });

  it("2001 = failure claim", () => {
    expect(parseCallback(body("2001", "Failed"))!.claim).toBe("failure");
  });

  it("0005 and unknown codes are 'unknown' — never a failure", () => {
    for (const c of ["0005", "9999", ""]) expect(parseCallback(body(c, null))!.claim).toBe("unknown");
    expect(parseCallback(body(null, null))).toBeNull(); // a null ResponseCode is not the documented shape
  });

  it("0000 with a contradicting status is not a success claim", () => {
    expect(parseCallback(body("0000", "Failed"))!.claim).toBe("unknown");
  });

  it("accepts numeric ResponseCode (2001 as a number) and a missing Data block", () => {
    expect(parseCallback(body(2001, "Failed"))!.claim).toBe("failure");
    const p = parseCallback({ ResponseCode: "0000" })!;
    expect(p.reference).toBeNull();
    expect(p.claim).toBe("success");
  });

  it("returns null for garbage bodies", () => {
    for (const b of [null, undefined, "x", 5, [], { ResponseCode: { a: 1 } }]) expect(parseCallback(b)).toBeNull();
  });

  it("truncates a huge description", () => {
    expect(parseCallback(body("0000", "Success", { Description: "d".repeat(5000) }))!.description!.length).toBe(300);
  });
});

describe("decideFromStatusCheck — every branch", () => {
  const NOW = new Date("2026-12-07T12:00:00Z");
  const future = new Date(NOW.getTime() + 60_000);
  const past = new Date(NOW.getTime() - 60_000);
  const sig = (o: Partial<Signals> = {}): Signals => ({ status: "pending", cancelSignalled: false, lastCallbackCode: null, expiresAt: future, ...o });
  const d = (kind: "paid" | "unpaid" | "refunded", s: Signals) => decideFromStatusCheck({ kind }, s, NOW).providerStatus;

  it("Paid → success regardless of any other signal (money wins)", () => {
    for (const s of [sig(), sig({ cancelSignalled: true }), sig({ lastCallbackCode: "2001" }), sig({ expiresAt: past, status: "expired" })]) expect(d("paid", s)).toBe("success");
  });

  it("Refunded → refunded", () => {
    expect(d("refunded", sig({ cancelSignalled: true }))).toBe("refunded");
  });

  it("Unpaid + callback 2001 → failed", () => {
    expect(d("unpaid", sig({ lastCallbackCode: "2001" }))).toBe("failed");
  });

  it("Unpaid + customer used the cancel link → cancelled", () => {
    expect(d("unpaid", sig({ cancelSignalled: true }))).toBe("cancelled");
  });

  it("Unpaid + our window ended → expired (boundary is inclusive)", () => {
    expect(d("unpaid", sig({ expiresAt: past }))).toBe("expired");
    expect(d("unpaid", sig({ expiresAt: NOW }))).toBe("expired");
  });

  it("Unpaid with no evidence stays pending — time alone inside the window never fails a payment", () => {
    expect(d("unpaid", sig())).toBe("pending");
    expect(d("unpaid", sig({ expiresAt: null }))).toBe("pending");
    expect(d("unpaid", sig({ lastCallbackCode: "0005" }))).toBe("pending");
    expect(d("unpaid", sig({ lastCallbackCode: "0000" }))).toBe("pending"); // callback said paid, Hubtel disagrees → keep waiting
  });

  it("precedence when several signals exist: failed (2001) > cancelled > expired", () => {
    expect(d("unpaid", sig({ lastCallbackCode: "2001", cancelSignalled: true, expiresAt: past }))).toBe("failed");
    expect(d("unpaid", sig({ cancelSignalled: true, expiresAt: past }))).toBe("cancelled");
  });

  it("always explains itself", () => {
    expect(decideFromStatusCheck({ kind: "unpaid" }, sig(), NOW).reason.length).toBeGreaterThan(10);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// HTTP clients with a fake transport
// ---------------------------------------------------------------------------------------------------------------

const okInitiate = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    responseCode: "0000",
    status: "Success",
    data: { checkoutUrl: "https://pay.hubtel.com/abc", checkoutId: "chk-1", clientReference: REF, checkoutDirectUrl: "https://pay.hubtel.com/abc/direct", ...over },
  });

const fake = (status: number, text: string) => vi.fn<HttpFn>(async () => ({ status, text }));
const failing = (err: unknown) => vi.fn<HttpFn>(async () => { throw err; });

const initInput = { reference: REF, amountMinor: 12_550, description: "Plants and Pure order 12", callbackUrl: "https://shop.example.com/cb", returnUrl: "https://shop.example.com/r", cancellationUrl: "https://shop.example.com/c" };

describe("initiateCheckout", () => {
  it("sends the documented request: URL, Basic auth, JSON body", async () => {
    const http = fake(200, okInitiate());
    const c = cfg({ HUBTEL_ENV: "production", HUBTEL_HTTP_PROXY_URL: PROXY });
    const out = await initiateCheckout(c, initInput, http);
    expect(out).toEqual({ checkoutUrl: "https://pay.hubtel.com/abc", checkoutId: "chk-1" });
    const [url, init, opts] = http.mock.calls[0]!;
    expect(url).toBe("https://payproxyapi.hubtel.com/items/initiate");
    expect(init.method).toBe("POST");
    expect(init.headers["Authorization"]).toBe(`Basic ${Buffer.from(`${API_ID}:${API_KEY}`).toString("base64")}`);
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body!)).toEqual({
      totalAmount: 125.5,
      description: "Plants and Pure order 12",
      callbackUrl: initInput.callbackUrl,
      returnUrl: initInput.returnUrl,
      cancellationUrl: initInput.cancellationUrl,
      merchantAccountNumber: "11684",
      clientReference: REF,
    });
    expect(opts.proxyUrl).toBeNull(); // initiating a checkout needs no allow-listed IP, so it goes out directly
    expect(opts.timeoutMs).toBeGreaterThan(0);
  });

  it("uses the sandbox URL in sandbox mode", async () => {
    const http = fake(200, okInitiate());
    await initiateCheckout(cfg(), initInput, http);
    expect(http.mock.calls[0]![0]).toBe("https://developers.hubtel.com/sandbox/v1/payproxyapi/items/initiate");
  });

  it("refuses an invalid reference before any network call", async () => {
    const http = fake(200, okInitiate());
    await expect(initiateCheckout(cfg(), { ...initInput, reference: "bad ref!" }, http)).rejects.toThrow(RangeError);
    expect(http).not.toHaveBeenCalled();
  });

  it.each([
    [401, "auth"],
    [403, "ip_blocked"],
    [404, "not_found"],
    [429, "rate_limited"],
    [500, "upstream"],
    [503, "upstream"],
    [400, "rejected"],
  ] as const)("HTTP %i → HubtelError kind %s", async (status, kind) => {
    const err = await initiateCheckout(cfg(), initInput, fake(status, JSON.stringify({ responseCode: "4000" }))).catch((e) => e);
    expect(err).toBeInstanceOf(HubtelError);
    expect(err.kind).toBe(kind);
    expect(err.httpStatus).toBe(status);
  });

  it("a non-0000 responseCode is rejected", async () => {
    const err = await initiateCheckout(cfg(), initInput, fake(200, JSON.stringify({ responseCode: "4000", status: "Failed" }))).catch((e) => e);
    expect(err.kind).toBe("rejected");
    expect(err.hubtelCode).toBe("4000");
  });

  it("garbage / wrong-shape bodies → bad_response", async () => {
    for (const text of ["", "<html>oops</html>", "null", "[]", JSON.stringify({ responseCode: "0000" }), JSON.stringify({ responseCode: "0000", data: { checkoutUrl: "nope", checkoutId: "x" } })]) {
      const err = await initiateCheckout(cfg(), initInput, fake(200, text)).catch((e) => e);
      expect(err).toBeInstanceOf(HubtelError);
      expect(["bad_response", "rejected"]).toContain(err.kind);
    }
  });

  it("rejects a checkout URL that is not a hubtel.com https page (open-redirect guard)", async () => {
    for (const url of ["https://evil.example.com/pay", "http://pay.hubtel.com/abc", "https://hubtel.com.evil.com/x", "https://nothubtel.com/x"]) {
      const err = await initiateCheckout(cfg(), initInput, fake(200, okInitiate({ checkoutUrl: url }))).catch((e) => e);
      expect(err).toBeInstanceOf(HubtelError);
      expect(err.kind).toBe("bad_response");
    }
    await expect(initiateCheckout(cfg(), initInput, fake(200, okInitiate({ checkoutUrl: "https://hubtel.com/x" })))).resolves.toBeTruthy();
  });

  it("rejects an answer for a different clientReference", async () => {
    const err = await initiateCheckout(cfg(), initInput, fake(200, okInitiate({ clientReference: "PP99H0123456789ab" }))).catch((e) => e);
    expect(err.kind).toBe("bad_response");
  });

  it("maps transport failures: timeout → timeout, others → network", async () => {
    expect((await initiateCheckout(cfg(), initInput, failing(new TransportError("timeout", "slow"))).catch((e) => e)).kind).toBe("timeout");
    expect((await initiateCheckout(cfg(), initInput, failing(new TransportError("network", "boom"))).catch((e) => e)).kind).toBe("network");
    expect((await initiateCheckout(cfg(), initInput, failing(new Error("weird"))).catch((e) => e)).kind).toBe("network");
  });

  it("no thrown message ever contains the API key, API id or callback secret", async () => {
    const cases: HttpFn[] = [
      fake(401, JSON.stringify({ responseCode: "0001", message: `bad ${API_KEY}` })),
      fake(500, `${API_KEY} ${SECRET}`),
      fake(200, `${API_KEY}`),
      failing(new TransportError("network", "connect failed")),
    ];
    for (const http of cases) {
      const err = await initiateCheckout(cfg(), initInput, http).catch((e) => e);
      const all = `${err.message} ${err.stack ?? ""}`;
      expect(all).not.toContain(API_KEY);
      expect(all).not.toContain(SECRET);
      expect(all).not.toContain(Buffer.from(`${API_ID}:${API_KEY}`).toString("base64"));
    }
  });
});

const statusBody = (status: string, over: Record<string, unknown> = {}) =>
  JSON.stringify({ message: "Successful", responseCode: "0000", data: { date: "2026-12-07T10:00:00", status, transactionId: "tx1", externalTransactionId: "ext1", paymentMethod: "mobilemoney", clientReference: REF, currencyCode: "ghs", amount: 125.5, charges: 0.5, amountAfterCharges: 125, isFulfilled: true, ...over } });

const PROXY = `https://pp:${"s".repeat(24)}@proxy.example.com:3128`;

describe("checkTransactionStatus routing", () => {
  it("production without a proxy refuses to check (no silent direct connection)", async () => {
    const http = fake(200, statusBody("Paid"));
    const err = await checkTransactionStatus(cfg({ HUBTEL_ENV: "production" }), REF, http).catch((e) => e);
    expect(err).toMatchObject({ kind: "proxy" });
    expect(http).not.toHaveBeenCalled();
  });
  it("a failing proxy is an error, never a 'Paid'", async () => {
    const http = failing(new TransportError("proxy", "proxy unreachable: ECONNREFUSED"));
    const err = await checkTransactionStatus(cfg({ HUBTEL_ENV: "production", HUBTEL_HTTP_PROXY_URL: PROXY }), REF, http).catch((e) => e);
    expect(err).toMatchObject({ kind: "proxy" });
    expect(http).toHaveBeenCalledTimes(1);
  });
  it("sandbox status checks go direct (no allow-list there)", async () => {
    const http = fake(200, statusBody("Paid"));
    await checkTransactionStatus(cfg(), REF, http);
    expect(http.mock.calls[0]![2].proxyUrl).toBeNull();
  });
});

describe("checkTransactionStatus", () => {
  it("builds the documented GET URL with the collection account and clientReference", async () => {
    const http = fake(200, statusBody("Paid"));
    await checkTransactionStatus(cfg({ HUBTEL_ENV: "production", HUBTEL_HTTP_PROXY_URL: PROXY }), REF, http);
    const [url, init, opts] = http.mock.calls[0]!;
    expect(opts.proxyUrl).toBe(PROXY); // the status check MUST use the fixed-IP proxy
    expect(url).toBe(`https://api-txnstatus.hubtel.com/transactions/11684/status?clientReference=${REF}`);
    expect(init.method).toBe("GET");
    expect(init.body).toBeUndefined();
    expect(init.headers["Authorization"]).toMatch(/^Basic /);
  });

  it("uses the documented sandbox status URL in sandbox mode", async () => {
    const http = fake(200, statusBody("Paid"));
    await checkTransactionStatus(cfg(), REF, http);
    expect(http.mock.calls[0]![0]).toBe(`https://developers.hubtel.com/sandbox/v1/api-txnstatus/transactions/11684/status?clientReference=${REF}`);
  });

  it("parses Paid / Unpaid / Refunded (case-insensitive) with amount in pesewas and upper-cased currency", async () => {
    const paid = await checkTransactionStatus(cfg(), REF, fake(200, statusBody("Paid")));
    expect(paid).toMatchObject({ kind: "paid", rawStatus: "Paid", amountMinor: 12550, currency: "GHS", transactionId: "tx1", externalTransactionId: "ext1", paymentMethod: "mobilemoney", clientReference: REF });
    expect((await checkTransactionStatus(cfg(), REF, fake(200, statusBody("UNPAID")))).kind).toBe("unpaid");
    expect((await checkTransactionStatus(cfg(), REF, fake(200, statusBody(" refunded ")))).kind).toBe("refunded");
  });

  it("keeps the full raw body for UAT evidence", async () => {
    const r = await checkTransactionStatus(cfg(), REF, fake(200, statusBody("Unpaid")));
    expect((r.raw as { data: { status: string } }).data.status).toBe("Unpaid");
  });

  it("accepts the 'currencycode' spelling and a string amount", async () => {
    const r = await checkTransactionStatus(cfg(), REF, fake(200, statusBody("Paid", { currencyCode: undefined, currencycode: "GHS", amount: "10.00" })));
    expect(r.currency).toBe("GHS");
    expect(r.amountMinor).toBe(1000);
  });

  it("an undocumented status is never guessed — it throws bad_response", async () => {
    for (const s of ["Pending", "Failed", "Cancelled", "Success", "", "Paid!"]) {
      const err = await checkTransactionStatus(cfg(), REF, fake(200, statusBody(s))).catch((e) => e);
      expect(err).toBeInstanceOf(HubtelError);
      expect(err.kind).toBe("bad_response");
    }
  });

  it.each([
    [401, "auth"],
    [403, "ip_blocked"],
    [404, "not_found"],
    [429, "rate_limited"],
    [502, "upstream"],
    [400, "rejected"],
  ] as const)("HTTP %i → %s", async (status, kind) => {
    const err = await checkTransactionStatus(cfg(), REF, fake(status, "{}")).catch((e) => e);
    expect(err.kind).toBe(kind);
  });

  it("garbage bodies → bad_response", async () => {
    for (const text of ["", "oops", "null", "{}", JSON.stringify({ data: {} }), JSON.stringify({ data: { status: 5 } })]) {
      const err = await checkTransactionStatus(cfg(), REF, fake(200, text)).catch((e) => e);
      expect(err.kind).toBe("bad_response");
    }
  });

  it("timeouts and network errors are classified, not swallowed", async () => {
    expect((await checkTransactionStatus(cfg(), REF, failing(new TransportError("timeout", "t"))).catch((e) => e)).kind).toBe("timeout");
    expect((await checkTransactionStatus(cfg(), REF, failing(new TransportError("network", "n"))).catch((e) => e)).kind).toBe("network");
  });

  it("refuses an invalid reference without calling out (no URL injection)", async () => {
    const http = fake(200, statusBody("Paid"));
    for (const bad of ["", "x&y=1", "../x", "PP1H12"]) await expect(checkTransactionStatus(cfg(), bad, http)).rejects.toThrow(RangeError);
    expect(http).not.toHaveBeenCalled();
  });

  it("never leaks credentials in errors", async () => {
    const err = await checkTransactionStatus(cfg(), REF, fake(500, `${API_KEY}`)).catch((e) => e);
    expect(`${err.message}`).not.toContain(API_KEY);
  });
});

describe("sandbox-only helpers", () => {
  const tok = "a".repeat(32);
  it("certification token and simulate header exist only in sandbox", () => {
    expect(cfg({ HUBTEL_CERTIFICATION_TOKEN: tok, HUBTEL_SIMULATE: "slow:4000" })).toMatchObject({ certificationToken: tok, simulate: "slow:4000" });
    const prod = cfg({ HUBTEL_ENV: "production", HUBTEL_HTTP_PROXY_URL: "http://127.0.0.1:3128", HUBTEL_CERTIFICATION_TOKEN: tok, HUBTEL_SIMULATE: "500" });
    expect(prod.certificationToken).toBeNull();
    expect(prod.simulate).toBeNull();
  });
  it("rejects a short token and an unknown simulate value", () => {
    expect(() => cfg({ HUBTEL_CERTIFICATION_TOKEN: "short" })).toThrow(/HUBTEL_CERTIFICATION_TOKEN/);
    expect(() => cfg({ HUBTEL_SIMULATE: "explode" })).toThrow(/HUBTEL_SIMULATE/);
  });
});
