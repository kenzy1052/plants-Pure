import { execFileSync } from "node:child_process";
import fs from "node:fs";
import https from "node:https";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { TransportError, __setTlsOverridesForTests, httpRequest } from "@/lib/server/hubtel-transport.server";

/** The TLS-protected proxy path, against a local stand-in (self-signed certificate made at test time). No network. */
const PASS = "x".repeat(24);
const GOOD = `Basic ${Buffer.from(`pp:${PASS}`).toString("base64")}`;
let dir: string;
let cert: string;
let target: https.Server;
let proxy: https.Server;
let tport: number;
let pport: number;
const reached: string[] = [];
const sockets = new Set<net.Socket>();

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "pp-httpsproxy-"));
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", path.join(dir, "k.pem"), "-out", path.join(dir, "c.pem"), "-days", "1", "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost,DNS:target.local,IP:127.0.0.1"], { stdio: "ignore" });
  cert = fs.readFileSync(path.join(dir, "c.pem"), "utf8");
  const opts = { key: fs.readFileSync(path.join(dir, "k.pem"), "utf8"), cert };
  target = https.createServer(opts, (_q, s) => {
    reached.push("hit");
    s.writeHead(200).end('{"ok":true}');
  });
  await new Promise<void>((r) => target.listen(0, "127.0.0.1", r));
  tport = (target.address() as AddressInfo).port;
  proxy = https.createServer(opts);
  proxy.on("connect", (req, sock) => {
    sockets.add(sock as net.Socket);
    sock.on("error", () => {});
    if (req.headers["proxy-authorization"] !== GOOD) return void sock.end("HTTP/1.1 407 Proxy Authentication Required\r\n\r\n");
    if (req.url !== `target.local:${tport}`) return void sock.end("HTTP/1.1 403 Forbidden\r\n\r\n");
    const up = net.connect(tport, "127.0.0.1", () => {
      sock.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      up.pipe(sock);
      sock.pipe(up);
    });
    up.on("error", () => sock.destroy());
  });
  await new Promise<void>((r) => proxy.listen(0, "127.0.0.1", r));
  pport = (proxy.address() as AddressInfo).port;
});
afterAll(async () => {
  for (const s of sockets) s.destroy();
  proxy.closeAllConnections?.();
  target.closeAllConnections?.();
  await new Promise((r) => proxy.close(r));
  await new Promise((r) => target.close(r));
  fs.rmSync(dir, { recursive: true, force: true });
});
afterEach(() => {
  reached.length = 0;
  __setTlsOverridesForTests({ ca: cert }, { ca: cert });
});

const url = () => `https://target.local:${tport}/transactions/1/status`;
const via = (pw = PASS) => `https://pp:${pw}@localhost:${pport}`;
const get = (u: string, proxyUrl: string) => httpRequest(u, { method: "GET", headers: {} }, { timeoutMs: 4000, proxyUrl }).catch((e) => e);

describe("HTTPS proxy", () => {
  it("tunnels through a TLS proxy with credentials", async () => {
    __setTlsOverridesForTests({ ca: cert }, { ca: cert });
    expect((await get(url(), via())).status).toBe(200);
    expect(reached).toHaveLength(1);
  });
  it("wrong password → proxy error 407, password not in the message", async () => {
    const err = await get(url(), via("y".repeat(24)));
    expect(err).toBeInstanceOf(TransportError);
    expect(err.kind).toBe("proxy");
    expect(err.message).toMatch(/407/);
    expect(err.message).not.toContain("yyyy");
  });
  it("destination outside the allow-list → 403, target never reached", async () => {
    const err = await get(`https://other.local:${tport}/x`, via());
    expect(err.kind).toBe("proxy");
    expect(err.message).toMatch(/403/);
    expect(reached).toHaveLength(0);
  });
  it("untrusted proxy certificate → refused", async () => {
    __setTlsOverridesForTests({ ca: cert }, undefined);
    const err = await get(url(), via());
    expect(err.kind).toBe("proxy");
    expect(reached).toHaveLength(0);
  });
  it("untrusted Hubtel-side certificate inside the tunnel → refused", async () => {
    __setTlsOverridesForTests(undefined, { ca: cert });
    const err = await get(url(), via());
    expect(err).toBeInstanceOf(TransportError);
    expect(reached).toHaveLength(0);
  });
  it("plain http:// proxy for a non-local host is rejected", async () => {
    const err = await get(url(), `http://pp:${PASS}@proxy.example.com:3128`);
    expect(err.kind).toBe("proxy");
    expect(err.message).toMatch(/https/);
  });
});
