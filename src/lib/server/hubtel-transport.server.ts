import http from "node:http";
import https from "node:https";
import tls from "node:tls";

/**
 * Minimal HTTP client for talking to Hubtel.
 *
 * Why not just `fetch`? Hubtel's Transaction Status Check only answers requests that come from an allow-listed
 * (static) IPv4 address, and Netlify's outbound addresses change. When `proxyUrl` is set, requests are sent
 * through an HTTP forward proxy that has a static IP (a "QuotaGuard Static"-style service, or your own server)
 * using the standard CONNECT tunnel, so TLS still runs end-to-end between this server and Hubtel.
 * Only Node built-ins are used: no extra npm package.
 *
 * The proxy URL must be `https://user:password@proxy-host:port`: the connection to the proxy is TLS (certificate
 * verified), so the proxy credentials never cross the internet in clear text. `http://` is accepted for
 * localhost only (development and tests).
 */

export type HttpInit = { method: "GET" | "POST"; headers: Record<string, string>; body?: string };
export type HttpResult = { status: number; text: string };

export type TransportErrorKind = "timeout" | "network" | "too_large" | "proxy";
export class TransportError extends Error {
  constructor(public kind: TransportErrorKind, message: string) {
    super(message);
    this.name = "TransportError";
  }
}

export type HttpFn = (url: string, init: HttpInit, opts: { timeoutMs: number; proxyUrl?: string | null }) => Promise<HttpResult>;

const MAX_BODY_BYTES = 1_000_000;

/** Test hook: extra TLS options for the tunnelled request (e.g. a test CA). Never set in production code. */
let tlsOverrides: tls.ConnectionOptions = {};
let proxyTlsOverrides: tls.ConnectionOptions = {};
export function __setTlsOverridesForTests(o: tls.ConnectionOptions | undefined, proxyO?: tls.ConnectionOptions) {
  tlsOverrides = o ?? {};
  proxyTlsOverrides = proxyO ?? {};
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export const httpRequest: HttpFn = async (url, init, opts) => {
  if (opts.proxyUrl) return viaProxy(url, init, opts.proxyUrl, opts.timeoutMs);
  return viaFetch(url, init, opts.timeoutMs);
};

async function viaFetch(url: string, init: HttpInit, timeoutMs: number): Promise<HttpResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: init.method, headers: init.headers, body: init.body, signal: ctrl.signal, cache: "no-store", redirect: "error" });
    const text = await res.text();
    if (text.length > MAX_BODY_BYTES) throw new TransportError("too_large", "response too large");
    return { status: res.status, text };
  } catch (err) {
    if (err instanceof TransportError) throw err;
    if (err instanceof Error && err.name === "AbortError") throw new TransportError("timeout", `no response within ${timeoutMs} ms`);
    throw new TransportError("network", err instanceof Error ? err.message : "network error");
  } finally {
    clearTimeout(timer);
  }
}

function viaProxy(rawUrl: string, init: HttpInit, rawProxy: string, timeoutMs: number): Promise<HttpResult> {
  return new Promise<HttpResult>((resolve, reject) => {
    let target: URL;
    let proxy: URL;
    try {
      target = new URL(rawUrl);
      proxy = new URL(rawProxy);
    } catch {
      reject(new TransportError("network", "invalid URL or proxy URL"));
      return;
    }
    const secure = proxy.protocol === "https:";
    if (!secure && !(proxy.protocol === "http:" && LOOPBACK.has(proxy.hostname))) {
      reject(new TransportError("proxy", "HUBTEL_HTTP_PROXY_URL must start with https:// (plain http:// is only allowed for localhost)"));
      return;
    }
    if (target.protocol !== "https:") {
      reject(new TransportError("network", "only https targets can be tunnelled"));
      return;
    }

    let settled = false;
    const cleanups: Array<() => void> = [];
    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      for (const c of cleanups) {
        try {
          c();
        } catch {
          /* ignore */
        }
      }
      fn();
    };
    const timer = setTimeout(() => done(() => reject(new TransportError("timeout", `no response within ${timeoutMs} ms`))), timeoutMs);

    const connectHeaders: Record<string, string> = { Host: `${target.hostname}:${target.port || 443}` };
    if (proxy.username || proxy.password) {
      const cred = `${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`;
      connectHeaders["Proxy-Authorization"] = `Basic ${Buffer.from(cred).toString("base64")}`;
    }

    // https.request runs TLS to the proxy with certificate and host-name checks ON (Proxy-Authorization is sent inside it).
    const connectReq = (secure ? https : http).request({
      host: proxy.hostname,
      port: Number(proxy.port || (secure ? 443 : 80)),
      method: "CONNECT",
      path: `${target.hostname}:${target.port || 443}`,
      headers: connectHeaders,
      ...(secure ? { servername: proxy.hostname, ...proxyTlsOverrides } : {}),
    });
    cleanups.push(() => connectReq.destroy());

    connectReq.on("connect", (res, socket) => {
      cleanups.push(() => socket.destroy());
      if (res.statusCode !== 200) {
        const why = res.statusCode === 407 ? "proxy rejected our credentials" : res.statusCode === 403 ? "proxy does not allow this destination" : "proxy refused the tunnel";
        done(() => reject(new TransportError("proxy", `${why} (HTTP ${res.statusCode})`)));
        return;
      }
      const req = https.request(
        {
          host: target.hostname,
          servername: target.hostname,
          port: Number(target.port || 443),
          method: init.method,
          path: `${target.pathname}${target.search}`,
          headers: { ...init.headers, Host: target.host, ...(init.body !== undefined ? { "Content-Length": String(Buffer.byteLength(init.body)) } : {}) },
          // No `agent` option on purpose: with `agent: false` Node builds a fresh agent that IGNORES createConnection
          // and would connect straight to Hubtel, silently bypassing the proxy (found by hubtel-transport.test.ts).
          // Run TLS to Hubtel over the tunnel the proxy opened for us (certificate checks stay ON).
          createConnection: () => tls.connect({ socket, servername: target.hostname, ...tlsOverrides }),
        },
        (resp) => {
          const chunks: Buffer[] = [];
          let size = 0;
          resp.on("data", (c: Buffer) => {
            size += c.length;
            if (size > MAX_BODY_BYTES) {
              done(() => reject(new TransportError("too_large", "response too large")));
              return;
            }
            chunks.push(c);
          });
          resp.on("end", () => done(() => resolve({ status: resp.statusCode ?? 0, text: Buffer.concat(chunks).toString("utf8") })));
          resp.on("error", (e) => done(() => reject(new TransportError("network", e.message))));
        },
      );
      cleanups.push(() => req.destroy());
      req.on("error", (e) => done(() => reject(new TransportError("network", e.message))));
      if (init.body !== undefined) req.write(init.body);
      req.end();
    });
    connectReq.on("error", (e) => done(() => reject(new TransportError("proxy", `proxy unreachable: ${e.message}`))));
    connectReq.end();
  });
}
