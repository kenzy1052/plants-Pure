import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { TransportError, __setTlsOverridesForTests, httpRequest } from "@/lib/server/hubtel-transport.server";

/**
 * Proves the "static-IP proxy" path of the Hubtel client against a LOCAL stand-in:
 *   our code → local HTTP CONNECT proxy → local HTTPS server (self-signed certificate made at test time).
 * No network access and no Hubtel account needed. It shows the tunnel mechanics are right (CONNECT line, proxy
 * credentials, TLS verified end-to-end through the tunnel, timeouts, refusals); it does NOT prove anything about
 * Hubtel's own servers or IP allow-listing.
 */

const HOST = "api.hubtel-test.local"; // not a real host: only the proxy knows how to reach it

let dir: string;
let certPem: string;
let keyPem: string;
let tlsServer: https.Server;
let tlsPort: number;
let proxyServer: http.Server;
let proxyPort: number;
let proxyMode: "ok" | "deny" | "hang" = "ok";
const openSockets = new Set<net.Socket>();
const connects: Array<{ url: string | undefined; headers: http.IncomingHttpHeaders }> = [];
const seen: Array<{ method?: string; url?: string; headers: http.IncomingHttpHeaders; body: string }> = [];
let respond: (req: http.IncomingMessage, res: http.ServerResponse, body: string) => void = (_q, res) => {
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ ok: true }));
};

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "pp-tls-"));
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", path.join(dir, "k.pem"), "-out", path.join(dir, "c.pem"), "-days", "1", "-subj", `/CN=${HOST}`, "-addext", `subjectAltName=DNS:${HOST}`], { stdio: "ignore" });
  certPem = fs.readFileSync(path.join(dir, "c.pem"), "utf8");
  keyPem = fs.readFileSync(path.join(dir, "k.pem"), "utf8");

  tlsServer = https.createServer({ key: keyPem, cert: certPem }, (req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      seen.push({ method: req.method, url: req.url, headers: req.headers, body });
      respond(req, res, body);
    });
  });
  await new Promise<void>((r) => tlsServer.listen(0, "127.0.0.1", r));
  tlsPort = (tlsServer.address() as AddressInfo).port;

  proxyServer = http.createServer((_q, res) => {
    res.writeHead(405).end();
  });
  proxyServer.on("connect", (req, clientSocket) => {
    connects.push({ url: req.url, headers: req.headers });
    openSockets.add(clientSocket as net.Socket);
    clientSocket.on("error", () => {});
    if (proxyMode === "hang") return;
    if (proxyMode === "deny") {
      clientSocket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
      return;
    }
    const upstream = net.connect(tlsPort, "127.0.0.1", () => {
      clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      upstream.pipe(clientSocket);
      clientSocket.pipe(upstream);
    });
    upstream.on("error", () => clientSocket.destroy());
    clientSocket.on("close", () => upstream.destroy());
  });
  await new Promise<void>((r) => proxyServer.listen(0, "127.0.0.1", r));
  proxyPort = (proxyServer.address() as AddressInfo).port;
});

afterAll(async () => {
  __setTlsOverridesForTests(undefined);
  for (const sock of openSockets) sock.destroy();
  proxyServer.closeAllConnections?.();
  tlsServer.closeAllConnections?.();
  await new Promise((r) => proxyServer.close(r));
  await new Promise((r) => tlsServer.close(r));
  fs.rmSync(dir, { recursive: true, force: true });
});

afterEach(() => {
  proxyMode = "ok";
  connects.length = 0;
  seen.length = 0;
  __setTlsOverridesForTests(undefined);
  respond = (_q, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
  };
});

const target = () => `https://${HOST}:${tlsPort}/transactions/11684/status?clientReference=PP1H0123456789ab`;
const proxyUrl = (cred = "") => `http://${cred}127.0.0.1:${proxyPort}`;

describe("httpRequest through an HTTP CONNECT proxy", () => {
  it("tunnels a GET, runs TLS end-to-end (certificate verified), and returns status + body", async () => {
    __setTlsOverridesForTests({ ca: certPem });
    const res = await httpRequest(target(), { method: "GET", headers: { Authorization: "Basic abc", Accept: "application/json" } }, { timeoutMs: 5000, proxyUrl: proxyUrl() });
    expect(res).toEqual({ status: 200, text: JSON.stringify({ ok: true }) });

    expect(connects).toHaveLength(1);
    expect(connects[0]!.url).toBe(`${HOST}:${tlsPort}`);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.method).toBe("GET");
    expect(seen[0]!.url).toBe("/transactions/11684/status?clientReference=PP1H0123456789ab");
    expect(seen[0]!.headers["authorization"]).toBe("Basic abc");
    expect(seen[0]!.headers["host"]).toBe(`${HOST}:${tlsPort}`);
  });

  it("sends a POST body with the right Content-Length", async () => {
    __setTlsOverridesForTests({ ca: certPem });
    const body = JSON.stringify({ totalAmount: 1.5, description: "Café" });
    let got = "";
    respond = (_q, res, b) => {
      got = b;
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end('{"created":true}');
    };
    const res = await httpRequest(target(), { method: "POST", headers: { "Content-Type": "application/json" }, body }, { timeoutMs: 5000, proxyUrl: proxyUrl() });
    expect(res.status).toBe(201);
    expect(res.text).toBe('{"created":true}');
    expect(got).toBe(body);
    expect(seen[0]!.headers["content-length"]).toBe(String(Buffer.byteLength(body)));
  });

  it("passes non-2xx statuses through untouched (the Hubtel client classifies them)", async () => {
    __setTlsOverridesForTests({ ca: certPem });
    respond = (_q, res) => {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end('{"responseCode":"4003"}');
    };
    const res = await httpRequest(target(), { method: "GET", headers: {} }, { timeoutMs: 5000, proxyUrl: proxyUrl() });
    expect(res).toEqual({ status: 403, text: '{"responseCode":"4003"}' });
  });

  it("sends Proxy-Authorization (Basic) when the proxy URL has credentials, decoding %-escapes", async () => {
    __setTlsOverridesForTests({ ca: certPem });
    await httpRequest(target(), { method: "GET", headers: {} }, { timeoutMs: 5000, proxyUrl: proxyUrl("user%40x:p%3Ass@") });
    const expected = `Basic ${Buffer.from("user@x:p:ss").toString("base64")}`;
    expect(connects[0]!.headers["proxy-authorization"]).toBe(expected);
  });

  it("sends no Proxy-Authorization when the proxy URL has no credentials", async () => {
    __setTlsOverridesForTests({ ca: certPem });
    await httpRequest(target(), { method: "GET", headers: {} }, { timeoutMs: 5000, proxyUrl: proxyUrl() });
    expect(connects[0]!.headers["proxy-authorization"]).toBeUndefined();
  });

  it("does NOT trust an unknown certificate (verification stays on): fails with a network error", async () => {
    // no CA override → the self-signed certificate must be rejected
    const err = await httpRequest(target(), { method: "GET", headers: {} }, { timeoutMs: 5000, proxyUrl: proxyUrl() }).catch((e) => e);
    expect(err).toBeInstanceOf(TransportError);
    expect(err.kind).toBe("network");
    expect(seen).toHaveLength(0); // the request never reached the server
  });

  it("fails if the certificate does not match the host we asked for", async () => {
    __setTlsOverridesForTests({ ca: certPem });
    // Ask for a different host name than the certificate was issued for
    const err = await httpRequest(`https://other.hubtel-test.local:${tlsPort}/x`, { method: "GET", headers: {} }, { timeoutMs: 5000, proxyUrl: proxyUrl() }).catch((e) => e);
    expect(err).toBeInstanceOf(TransportError);
    expect(err.kind).toBe("network");
    expect(seen).toHaveLength(0);
  });

  it("a proxy that refuses the tunnel (403) → TransportError network, naming the status", async () => {
    proxyMode = "deny";
    const err = await httpRequest(target(), { method: "GET", headers: {} }, { timeoutMs: 5000, proxyUrl: proxyUrl() }).catch((e) => e);
    expect(err).toBeInstanceOf(TransportError);
    expect(err.kind).toBe("network");
    expect(err.message).toMatch(/403/);
    expect(seen).toHaveLength(0);
  });

  it("a proxy that never answers → TransportError timeout", async () => {
    proxyMode = "hang";
    const t0 = Date.now();
    const err = await httpRequest(target(), { method: "GET", headers: {} }, { timeoutMs: 300, proxyUrl: proxyUrl() }).catch((e) => e);
    expect(err).toBeInstanceOf(TransportError);
    expect(err.kind).toBe("timeout");
    expect(Date.now() - t0).toBeLessThan(2500);
  });

  it("an upstream that accepts but never replies → timeout (the whole exchange is bounded)", async () => {
    __setTlsOverridesForTests({ ca: certPem });
    respond = () => {
      /* never respond */
    };
    const err = await httpRequest(target(), { method: "GET", headers: {} }, { timeoutMs: 300, proxyUrl: proxyUrl() }).catch((e) => e);
    expect(err).toBeInstanceOf(TransportError);
    expect(err.kind).toBe("timeout");
  });

  it("an unreachable proxy → network error mentioning the proxy", async () => {
    const dead = net.createServer();
    await new Promise<void>((r) => dead.listen(0, "127.0.0.1", r));
    const port = (dead.address() as AddressInfo).port;
    await new Promise((r) => dead.close(r));
    const err = await httpRequest(target(), { method: "GET", headers: {} }, { timeoutMs: 3000, proxyUrl: `http://127.0.0.1:${port}` }).catch((e) => e);
    expect(err).toBeInstanceOf(TransportError);
    expect(err.kind).toBe("network");
    expect(err.message).toMatch(/proxy/i);
  });

  it("rejects a response larger than 1 MB", async () => {
    __setTlsOverridesForTests({ ca: certPem });
    respond = (_q, res) => {
      res.writeHead(200);
      res.end("x".repeat(1_200_000));
    };
    const err = await httpRequest(target(), { method: "GET", headers: {} }, { timeoutMs: 8000, proxyUrl: proxyUrl() }).catch((e) => e);
    expect(err).toBeInstanceOf(TransportError);
    expect(err.kind).toBe("too_large");
  });

  it("refuses a proxy URL that is not http://, a non-https target, and malformed URLs", async () => {
    const run = (url: string, proxy: string) => httpRequest(url, { method: "GET", headers: {} }, { timeoutMs: 1000, proxyUrl: proxy }).catch((e) => e);
    expect((await run(target(), "https://127.0.0.1:1")).message).toMatch(/http:\/\//);
    expect((await run("http://example.com/x", proxyUrl())).message).toMatch(/https/);
    const bad = await run("not a url", proxyUrl());
    expect(bad).toBeInstanceOf(TransportError);
    expect(connects).toHaveLength(0);
  });
});

describe("httpRequest without a proxy (fetch path, stubbed fetch)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns status and text and sends method/headers/body, never following redirects", async () => {
    const f = vi.fn(async () => new Response('{"a":1}', { status: 200 }));
    vi.stubGlobal("fetch", f);
    const res = await httpRequest("https://payproxyapi.hubtel.com/items/initiate", { method: "POST", headers: { A: "b" }, body: "{}" }, { timeoutMs: 1000 });
    expect(res).toEqual({ status: 200, text: '{"a":1}' });
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("error");
    expect(init.body).toBe("{}");
  });

  it("an aborted request becomes a timeout; any other failure a network error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((_u: string, init: RequestInit) => new Promise((_res, rej) => init.signal!.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))))),
    );
    const t = await httpRequest("https://x.test/", { method: "GET", headers: {} }, { timeoutMs: 50 }).catch((e) => e);
    expect(t).toBeInstanceOf(TransportError);
    expect(t.kind).toBe("timeout");

    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    const n = await httpRequest("https://x.test/", { method: "GET", headers: {} }, { timeoutMs: 50 }).catch((e) => e);
    expect(n.kind).toBe("network");
  });
});
