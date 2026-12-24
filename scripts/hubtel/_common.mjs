// Shared helpers for the scripts in this folder. No npm packages needed (Node 18+).
// Secrets are read from the environment (or .env.local) and are NEVER printed.
import { readFileSync, existsSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import tls from "node:tls";

/** Loads KEY=value lines from .env.local (if present) without overriding variables that are already set. */
export function loadEnvFile(path = ".env.local") {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || m[1] in process.env) continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}

export function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=");
      out[k] = v ?? (argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true);
    } else out._.push(a);
  }
  return out;
}

/** One HTTP(S) request, optionally through an HTTP CONNECT proxy (the static-IP set-up). Returns {status, text}. */
export function request(url, { method = "GET", headers = {}, body, proxy, timeoutMs = 10000 } = {}) {
  const u = new URL(url);
  const lib = u.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const finish = (opts) => {
      const req = lib.request(u, { method, headers, timeout: timeoutMs, ...opts }, (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, text: Buffer.concat(chunks).toString("utf8") }));
      });
      req.on("timeout", () => req.destroy(new Error("timeout")));
      req.on("error", reject);
      if (body) req.write(body);
      req.end();
    };
    if (!proxy || u.protocol !== "https:") return finish({});
    // HTTPS through a forward proxy: ask the proxy for a tunnel, then speak TLS through it.
    const p = new URL(proxy);
    const auth = p.username ? { "Proxy-Authorization": "Basic " + Buffer.from(`${decodeURIComponent(p.username)}:${decodeURIComponent(p.password)}`).toString("base64") } : {};
    const secure = p.protocol === "https:"; // our VPS proxy speaks TLS (certificate checked); http:// is for localhost only
    const c = (secure ? https : http).request({ host: p.hostname, port: p.port || (secure ? 443 : 80), ...(secure ? { servername: p.hostname } : {}), method: "CONNECT", path: `${u.hostname}:${u.port || 443}`, headers: { Host: `${u.hostname}:${u.port || 443}`, ...auth }, timeout: timeoutMs });
    c.on("connect", (res, socket) => {
      if (res.statusCode !== 200) { socket.destroy(); return reject(new Error(`proxy refused the tunnel (HTTP ${res.statusCode})`)); }
      finish({ createConnection: () => tls.connect({ socket, servername: u.hostname }), agent: undefined });
    });
    c.on("timeout", () => c.destroy(new Error("proxy timeout")));
    c.on("error", reject);
    c.end();
  });
}

/** Masks anything that looks like personal data (phone numbers, names, e-mails) before it is written to a UAT file. */
export function maskPersonal(value, key = "") {
  if (Array.isArray(value)) return value.map((v) => maskPersonal(v, key));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, maskPersonal(v, k)]));
  if (typeof value === "string" && /phone|msisdn|mobile|number$|name|email|customer/i.test(key) && !/reference|clientref/i.test(key)) {
    const digits = value.replace(/\D/g, "");
    return digits.length >= 7 ? `${"*".repeat(Math.max(0, digits.length - 3))}${digits.slice(-3)}` : value.includes("@") ? "***@***" : "***";
  }
  return value;
}

export function fail(msg) { console.error(`\nERROR: ${msg}\n`); process.exit(1); }
