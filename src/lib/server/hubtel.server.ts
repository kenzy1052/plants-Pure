import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { httpRequest, TransportError, type HttpFn } from "./hubtel-transport.server";

/**
 * Hubtel Online Checkout (redirect) + Transaction Status Check.
 * Source of truth: https://developers.hubtel.com/docs/api-documentation/payment-apis/online-checkout
 *
 *   POST {checkout}/items/initiate                       → checkoutUrl
 *   GET  {status}/transactions/{collectionAccount}/status?clientReference=…   → Paid | Unpaid | Refunded
 *
 * Hard facts from the documentation that shape this file:
 *  - Callbacks carry NO signature. A callback is only a hint to go and ask Hubtel (the status check).
 *  - The status check answers only Paid / Unpaid / Refunded. "Unpaid" alone cannot tell pending, failed,
 *    cancelled or expired apart, and Hubtel says never to treat a timer alone as a failure. Those
 *    decisions are made in payment-lifecycle.server.ts from the signals we hold, not here.
 *  - In production the status check only answers allow-listed IPv4 addresses (403 or timeout otherwise).
 */

export type HubtelEnvName = "sandbox" | "production";

export type HubtelConfig = {
  env: HubtelEnvName;
  apiId: string;
  apiKey: string;
  collectionAccount: string;
  checkoutBaseUrl: string;
  statusBaseUrl: string;
  appUrl: string;
  callbackSecret: string;
  proxyUrl: string | null;
  /** Production only: lets the status check go straight out. Needs a fixed IP at Netlify, which a normal plan does not have. */
  allowDirectStatus: boolean;
  /** Sandbox only: a fixed secret that lets Hubtel's integration check send synthetic callbacks (they cannot know our per-payment secret). */
  certificationToken: string | null;
  /** Sandbox only: value for Hubtel's `Hubtel-Simulate` header (timeout, 500, 503, rate_limit, slow:4000) to rehearse failures. */
  simulate: string | null;
  callbackIps: string[];
  enforceCallbackIp: boolean;
};

export class HubtelConfigError extends Error {
  constructor(public missing: string[], message?: string) {
    super(message ?? `Hubtel is not configured: ${missing.join(", ")}`);
    this.name = "HubtelConfigError";
  }
}

export type HubtelErrorKind = "auth" | "ip_blocked" | "rejected" | "not_found" | "rate_limited" | "upstream" | "network" | "timeout" | "bad_response" | "proxy";

export class HubtelError extends Error {
  constructor(public kind: HubtelErrorKind, message: string, public httpStatus?: number, public hubtelCode?: string) {
    super(message);
    this.name = "HubtelError";
  }
}

const SANDBOX_CHECKOUT = "https://developers.hubtel.com/sandbox/v1/payproxyapi";
const SANDBOX_STATUS = "https://developers.hubtel.com/sandbox/v1/api-txnstatus";
const PROD_CHECKOUT = "https://payproxyapi.hubtel.com";
const PROD_STATUS = "https://api-txnstatus.hubtel.com";
/** Documented address Hubtel sends Online Checkout callbacks from. */
export const DEFAULT_CALLBACK_IPS = ["108.129.40.25"];

const trimSlash = (s: string) => s.replace(/\/+$/, "");
const blank = (v: string | undefined) => (v ?? "").trim() === "";

/** Reads and validates the Hubtel settings. Throws HubtelConfigError naming every missing or invalid variable. */
/** The status-check proxy must be https:// with a user name and a long password (http:// only for localhost). */
function proxyProblem(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return "not a valid URL; use https://USER:PASSWORD@proxy.example.com:3128";
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) return "must start with https:// (http:// is only for localhost)";
  if (!local && (!u.username || decodeURIComponent(u.password).length < 24)) return "needs a user name and a password of at least 24 characters";
  return null;
}

export function loadHubtelConfig(e: Record<string, string | undefined> = process.env): HubtelConfig {
  const problems: string[] = [];
  const envName = (e["HUBTEL_ENV"] ?? "").trim().toLowerCase();
  if (envName !== "sandbox" && envName !== "production") problems.push("HUBTEL_ENV (must be 'sandbox' or 'production')");
  for (const k of ["HUBTEL_API_ID", "HUBTEL_API_KEY", "HUBTEL_COLLECTION_ACCOUNT", "APP_URL"]) if (blank(e[k])) problems.push(k);

  const secret = (e["HUBTEL_CALLBACK_SECRET"] ?? "").trim();
  if (secret.length < 32) problems.push("HUBTEL_CALLBACK_SECRET (at least 32 characters, e.g. `openssl rand -hex 32`)");

  const appUrl = trimSlash((e["APP_URL"] ?? "").trim());
  if (appUrl) {
    let ok = false;
    try {
      const u = new URL(appUrl);
      ok = u.protocol === "https:" || (u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1"));
    } catch {
      /* invalid */
    }
    if (!ok) problems.push("APP_URL (must be your public https:// address, e.g. https://www.plantsandpure.com)");
  }

  const proxy = (e["HUBTEL_HTTP_PROXY_URL"] ?? "").trim();
  if (proxy) {
    const why = proxyProblem(proxy);
    if (why) problems.push(`HUBTEL_HTTP_PROXY_URL (${why})`);
  }

  const certTok = (e["HUBTEL_CERTIFICATION_TOKEN"] ?? "").trim();
  if (envName === "sandbox" && certTok && !/^[A-Za-z0-9_-]{24,}$/.test(certTok)) problems.push("HUBTEL_CERTIFICATION_TOKEN (at least 24 letters, digits, - or _)");
  const simulate = (e["HUBTEL_SIMULATE"] ?? "").trim();
  if (envName === "sandbox" && simulate && !/^(timeout|500|503|rate_limit|slow:\d{1,5})$/.test(simulate)) problems.push("HUBTEL_SIMULATE (timeout, 500, 503, rate_limit or slow:4000)");

  if (problems.length) throw new HubtelConfigError(problems);

  const sandbox = envName === "sandbox";
  const ips = (e["HUBTEL_CALLBACK_IPS"] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return {
    env: sandbox ? "sandbox" : "production",
    apiId: e["HUBTEL_API_ID"]!.trim(),
    apiKey: e["HUBTEL_API_KEY"]!.trim(),
    collectionAccount: e["HUBTEL_COLLECTION_ACCOUNT"]!.trim(),
    checkoutBaseUrl: trimSlash((e["HUBTEL_CHECKOUT_BASE_URL"] ?? "").trim() || (sandbox ? SANDBOX_CHECKOUT : PROD_CHECKOUT)),
    statusBaseUrl: trimSlash((e["HUBTEL_STATUS_BASE_URL"] ?? "").trim() || (sandbox ? SANDBOX_STATUS : PROD_STATUS)),
    appUrl,
    callbackSecret: secret,
    proxyUrl: proxy || null,
    allowDirectStatus: (e["HUBTEL_ALLOW_DIRECT_STATUS"] ?? "").trim().toLowerCase() === "true",
    certificationToken: sandbox && certTok ? certTok : null,
    simulate: sandbox && simulate ? simulate : null,
    callbackIps: ips.length ? ips : DEFAULT_CALLBACK_IPS,
    enforceCallbackIp: (e["HUBTEL_ENFORCE_CALLBACK_IP"] ?? "").trim().toLowerCase() === "true",
  };
}

// ---------------------------------------------------------------------------------------------------------------
// References, tokens, amounts
// ---------------------------------------------------------------------------------------------------------------

/** Hubtel allows up to 32 characters and asks for letters and digits. Ours: PP + order number + H + 12 hex = ≤ 25. */
export function newPaymentReference(orderNumber: number): string {
  if (!Number.isInteger(orderNumber) || orderNumber < 1 || orderNumber > 9_999_999_999) throw new RangeError("invalid order number");
  return `PP${orderNumber}H${randomBytes(6).toString("hex")}`;
}

export const HUBTEL_REFERENCE = /^PP\d{1,10}H[0-9a-f]{12}$/;

/** Per-payment secret that goes into the callback URL we give Hubtel. Only our own request can know it. */
export function callbackToken(secret: string, reference: string): string {
  return createHmac("sha256", secret).update(`hubtel-callback:${reference}`).digest("hex").slice(0, 40);
}

export function verifyCallbackToken(secret: string, reference: string, token: string): boolean {
  if (!secret || !reference || !token) return false;
  const expected = Buffer.from(callbackToken(secret, reference));
  const given = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Pesewas → the GHS amount Hubtel wants (at most 2 decimals, e.g. 0.5). */
export function toHubtelAmount(minor: number): number {
  if (!Number.isInteger(minor) || minor <= 0) throw new RangeError("amount must be a positive whole number of pesewas");
  return Number((minor / 100).toFixed(2));
}

/** A GHS amount reported by Hubtel → pesewas. null when it is not a usable number. */
export function fromHubtelAmount(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

/** Hubtel rejects special characters in the description. */
export function safeDescription(orderNumber: number): string {
  return `Plants and Pure order ${orderNumber}`.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 100);
}

export function paymentUrls(cfg: Pick<HubtelConfig, "appUrl" | "callbackSecret">, reference: string) {
  const q = encodeURIComponent(reference);
  return {
    callbackUrl: `${cfg.appUrl}/api/public/webhooks/hubtel/${callbackToken(cfg.callbackSecret, reference)}`,
    returnUrl: `${cfg.appUrl}/checkout/callback?reference=${q}`,
    cancellationUrl: `${cfg.appUrl}/checkout/callback?reference=${q}&cancelled=1`,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Online Checkout: initiate
// ---------------------------------------------------------------------------------------------------------------

const INITIATE_TIMEOUT_MS = 8_000;
const STATUS_TIMEOUT_MS = 6_000;

const basicAuth = (cfg: HubtelConfig) => `Basic ${Buffer.from(`${cfg.apiId}:${cfg.apiKey}`).toString("base64")}`;

const initiateSchema = z.object({
  responseCode: z.string(),
  status: z.string().optional(),
  data: z
    .object({
      checkoutUrl: z.string().url(),
      checkoutId: z.string().min(1),
      clientReference: z.string().optional(),
      checkoutDirectUrl: z.string().optional(),
      message: z.string().optional().nullable(),
    })
    .passthrough()
    .optional(),
});

export type CheckoutSession = { checkoutUrl: string; checkoutId: string };

function classifyHttp(status: number, body: unknown): HubtelError | null {
  const code = typeof (body as { responseCode?: unknown } | null)?.responseCode === "string" ? (body as { responseCode: string }).responseCode : undefined;
  if (status >= 200 && status < 300) return null;
  if (status === 401) return new HubtelError("auth", "Hubtel rejected the API credentials or the account number (401).", status, code);
  if (status === 403) return new HubtelError("ip_blocked", "Hubtel refused the request (403): this server's IP is not allow-listed, or the account cannot use this service.", status, code);
  if (status === 404) return new HubtelError("not_found", "Hubtel has no record for this request (404).", status, code);
  if (status === 429) return new HubtelError("rate_limited", "Hubtel asked us to slow down (429).", status, code);
  if (status >= 500) return new HubtelError("upstream", `Hubtel is having problems (HTTP ${status}).`, status, code);
  return new HubtelError("rejected", `Hubtel rejected the request (HTTP ${status}${code ? `, code ${code}` : ""}).`, status, code);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function send(http: HttpFn, cfg: HubtelConfig, url: string, init: { method: "GET" | "POST"; body?: string }, timeoutMs: number, viaProxy = false) {
  try {
    return await http(url, { method: init.method, body: init.body, headers: { Authorization: basicAuth(cfg), Accept: "application/json", "Content-Type": "application/json", "Cache-Control": "no-cache" , ...(cfg.simulate ? { "Hubtel-Simulate": cfg.simulate } : {}) } }, { timeoutMs, proxyUrl: viaProxy ? cfg.proxyUrl : null });
  } catch (err) {
    if (err instanceof TransportError) throw new HubtelError(err.kind === "timeout" ? "timeout" : err.kind === "proxy" ? "proxy" : "network", err.message);
    throw new HubtelError("network", err instanceof Error ? err.message : "network error");
  }
}

/** Creates the hosted checkout. `checkoutUrl` is where the customer is sent. */
export async function initiateCheckout(
  cfg: HubtelConfig,
  input: { reference: string; amountMinor: number; description: string; callbackUrl: string; returnUrl: string; cancellationUrl: string },
  http: HttpFn = httpRequest,
): Promise<CheckoutSession> {
  if (!HUBTEL_REFERENCE.test(input.reference)) throw new RangeError("invalid payment reference");
  const body = JSON.stringify({
    totalAmount: toHubtelAmount(input.amountMinor),
    description: input.description,
    callbackUrl: input.callbackUrl,
    returnUrl: input.returnUrl,
    cancellationUrl: input.cancellationUrl,
    merchantAccountNumber: cfg.collectionAccount,
    clientReference: input.reference,
  });
  const res = await send(http, cfg, `${cfg.checkoutBaseUrl}/items/initiate`, { method: "POST", body }, INITIATE_TIMEOUT_MS);
  const json = parseJson(res.text);
  const httpErr = classifyHttp(res.status, json);
  if (httpErr) throw httpErr;
  const parsed = initiateSchema.safeParse(json);
  if (!parsed.success) throw new HubtelError("bad_response", "Hubtel's checkout response was not in the documented shape.", res.status);
  if (parsed.data.responseCode !== "0000" || !parsed.data.data) {
    throw new HubtelError("rejected", `Hubtel did not create the checkout (code ${parsed.data.responseCode}).`, res.status, parsed.data.responseCode);
  }
  const { checkoutUrl, checkoutId, clientReference } = parsed.data.data;
  if (clientReference !== undefined && clientReference !== input.reference) {
    throw new HubtelError("bad_response", "Hubtel answered for a different clientReference.", res.status);
  }
  // The customer is redirected to this address, so insist it is a Hubtel https page.
  const host = new URL(checkoutUrl).hostname;
  if (new URL(checkoutUrl).protocol !== "https:" || !(host === "hubtel.com" || host.endsWith(".hubtel.com"))) {
    throw new HubtelError("bad_response", "Hubtel returned a checkout address that is not a hubtel.com https page.", res.status);
  }
  return { checkoutUrl, checkoutId };
}

// ---------------------------------------------------------------------------------------------------------------
// Transaction Status Check
// ---------------------------------------------------------------------------------------------------------------

const statusSchema = z
  .object({
    responseCode: z.string().optional(),
    message: z.string().optional().nullable(),
    data: z
      .object({
        status: z.string(),
        clientReference: z.string().optional().nullable(),
        transactionId: z.string().optional().nullable(),
        externalTransactionId: z.string().optional().nullable(),
        paymentMethod: z.string().optional().nullable(),
        currencyCode: z.string().optional().nullable(),
        currencycode: z.string().optional().nullable(),
        amount: z.union([z.number(), z.string()]).optional().nullable(),
        charges: z.union([z.number(), z.string()]).optional().nullable(),
        date: z.string().optional().nullable(),
      })
      .passthrough(),
  })
  .passthrough();

export type StatusKind = "paid" | "unpaid" | "refunded";

export type StatusCheck = {
  kind: StatusKind;
  /** Exactly what Hubtel said: Paid, Unpaid or Refunded. */
  rawStatus: string;
  clientReference: string | null;
  amountMinor: number | null;
  currency: string | null;
  transactionId: string | null;
  externalTransactionId: string | null;
  paymentMethod: string | null;
  date: string | null;
  message: string | null;
  /** The full response body, kept for investigation and UAT evidence. */
  raw: unknown;
};

/** Asks Hubtel about one payment. Anything other than a clean, documented answer throws HubtelError. */
export async function checkTransactionStatus(cfg: HubtelConfig, reference: string, http: HttpFn = httpRequest): Promise<StatusCheck> {
  if (!HUBTEL_REFERENCE.test(reference)) throw new RangeError("invalid payment reference");
  // Hubtel answers status checks only from an allow-listed IP, so in production they MUST leave through the VPS proxy.
  // Never fall back to a direct connection: an unverified payment stays pending until the check can really run.
  if (cfg.env === "production" && !cfg.proxyUrl && !cfg.allowDirectStatus)
    throw new HubtelError("proxy", "Production status checks need HUBTEL_HTTP_PROXY_URL (a fixed-IP proxy).");
  const url = `${cfg.statusBaseUrl}/transactions/${encodeURIComponent(cfg.collectionAccount)}/status?clientReference=${encodeURIComponent(reference)}`;
  const res = await send(http, cfg, url, { method: "GET" }, STATUS_TIMEOUT_MS, true);
  const json = parseJson(res.text);
  const httpErr = classifyHttp(res.status, json);
  if (httpErr) throw httpErr;
  const parsed = statusSchema.safeParse(json);
  if (!parsed.success) throw new HubtelError("bad_response", "Hubtel's status response was not in the documented shape.", res.status);
  const d = parsed.data.data;
  const s = d.status.trim().toLowerCase();
  const kind: StatusKind | null = s === "paid" ? "paid" : s === "unpaid" ? "unpaid" : s === "refunded" ? "refunded" : null;
  // Not one of the three documented values: never guess. The caller treats this like "could not verify".
  if (!kind) throw new HubtelError("bad_response", `Hubtel returned an undocumented status "${d.status.slice(0, 40)}".`, res.status);
  return {
    kind,
    rawStatus: d.status,
    clientReference: d.clientReference ?? null,
    amountMinor: fromHubtelAmount(d.amount),
    currency: (d.currencyCode ?? d.currencycode ?? null)?.toString().toUpperCase() ?? null,
    transactionId: d.transactionId ?? null,
    externalTransactionId: d.externalTransactionId ?? null,
    paymentMethod: d.paymentMethod ?? null,
    date: d.date ?? null,
    message: parsed.data.message ?? null,
    raw: json,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Callback
// ---------------------------------------------------------------------------------------------------------------

const callbackSchema = z
  .object({
    ResponseCode: z.union([z.string(), z.number()]).optional(),
    Status: z.string().optional().nullable(),
    Data: z
      .object({
        CheckoutId: z.string().optional().nullable(),
        SalesInvoiceId: z.string().optional().nullable(),
        ClientReference: z.string().optional().nullable(),
        Status: z.string().optional().nullable(),
        Amount: z.union([z.number(), z.string()]).optional().nullable(),
        Description: z.string().optional().nullable(),
        PaymentDetails: z.object({ PaymentType: z.string().optional().nullable(), Channel: z.string().optional().nullable() }).passthrough().optional().nullable(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

export type ParsedCallback = {
  reference: string | null;
  responseCode: string | null;
  status: string | null;
  checkoutId: string | null;
  amountMinor: number | null;
  description: string | null;
  /** What the callback CLAIMS. Never used to mark a payment paid. */
  claim: "success" | "failure" | "unknown";
};

/**
 * Reads a callback body. Documented fields: ResponseCode "0000" = paid, "2001" = failed (covers declined, wrong
 * PIN, insufficient funds and expiry); anything else is "unknown" and is deliberately NOT treated as a failure.
 */
export function parseCallback(body: unknown): ParsedCallback | null {
  const parsed = callbackSchema.safeParse(body);
  if (!parsed.success) return null;
  const p = parsed.data;
  const code = p.ResponseCode === undefined ? null : String(p.ResponseCode);
  const status = p.Data?.Status ?? p.Status ?? null;
  const claim = code === "0000" && (status === null || status.toLowerCase() === "success") ? "success" : code === "2001" ? "failure" : "unknown";
  return {
    reference: p.Data?.ClientReference ?? null,
    responseCode: code,
    status,
    checkoutId: p.Data?.CheckoutId ?? null,
    amountMinor: fromHubtelAmount(p.Data?.Amount),
    description: p.Data?.Description?.slice(0, 300) ?? null,
    claim,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Turning a status check into one of OUR payment statuses
// ---------------------------------------------------------------------------------------------------------------

export type Signals = {
  /** Current status of the payment row. */
  status: string;
  /** Customer came back through Hubtel's cancellation URL. */
  cancelSignalled: boolean;
  /** ResponseCode of the last Hubtel callback, if any. */
  lastCallbackCode: string | null;
  /** Description from that callback, for the record. */
  lastCallbackText?: string | null;
  /** End of our payment window (business rule). */
  expiresAt: Date | null;
};

export type Decision = {
  /** Value to hand to apply_payment_result. */
  providerStatus: "success" | "refunded" | "failed" | "cancelled" | "expired" | "pending";
  /** Why, in words, for logs and UAT. */
  reason: string;
};

/**
 * The single place that decides what a status check means.
 *
 *   Paid      → success   (the database then checks amount and currency)
 *   Refunded  → refunded
 *   Unpaid    → we know only that no payment is confirmed. We name a more specific outcome ONLY when we hold
 *               evidence for it:
 *                 · Hubtel's own callback said 2001 (documented failure)        → failed
 *                 · the customer came back through Hubtel's cancel link          → cancelled
 *                 · our own payment window (a documented business timeout) ended → expired
 *               otherwise it stays pending. A short elapsed time alone never fails a payment.
 */
export function decideFromStatusCheck(check: Pick<StatusCheck, "kind">, sig: Signals, now: Date = new Date()): Decision {
  if (check.kind === "paid") return { providerStatus: "success", reason: "Hubtel status check: Paid" };
  if (check.kind === "refunded") return { providerStatus: "refunded", reason: "Hubtel status check: Refunded" };
  if (sig.lastCallbackCode === "2001") return { providerStatus: "failed", reason: "Hubtel callback reported failure (2001) and the status check shows Unpaid" };
  if (sig.cancelSignalled) return { providerStatus: "cancelled", reason: "Customer returned through the cancellation link and the status check shows Unpaid" };
  if (sig.expiresAt && now.getTime() >= sig.expiresAt.getTime()) return { providerStatus: "expired", reason: "Our payment window ended and the status check shows Unpaid" };
  return { providerStatus: "pending", reason: "Unpaid with no failure, cancellation or expiry evidence yet" };
}
