#!/usr/bin/env node
// Asks Hubtel for the status of ONE payment, from THIS machine, and prints Hubtel's real answer.
//
// Why you want this:
//   1. It proves your static IP is allowed by Hubtel (a 403/401 here means it is not, or the keys are wrong).
//   2. It gives you a REAL status-check response to attach to the Hubtel UAT pack. Nothing is invented here.
//
// Usage:   node scripts/hubtel/check-status.mjs PP123H0a1b2c3d4e5f [--save] [--show-url]
// Reads:   HUBTEL_ENV, HUBTEL_API_ID, HUBTEL_API_KEY, HUBTEL_COLLECTION_ACCOUNT (from .env.local or the environment)
// Optional: HUBTEL_HTTP_PROXY_URL (static-IP proxy), HUBTEL_STATUS_BASE_URL (reverse proxy / local test server)
import { mkdirSync, writeFileSync } from "node:fs";
import { fail, loadEnvFile, maskPersonal, parseArgs, request } from "./_common.mjs";

loadEnvFile();
const args = parseArgs(process.argv.slice(2));
const reference = args._[0];
if (!reference) fail("Give the payment reference, e.g.  node scripts/hubtel/check-status.mjs PP123H0a1b2c3d4e5f");
if (!/^[A-Za-z0-9-]{1,32}$/.test(reference)) fail("That reference has characters Hubtel does not accept (letters and digits only, max 32).");

const e = process.env;
const missing = ["HUBTEL_ENV", "HUBTEL_API_ID", "HUBTEL_API_KEY", "HUBTEL_COLLECTION_ACCOUNT"].filter((k) => !(e[k] ?? "").trim());
if (missing.length) fail(`Missing: ${missing.join(", ")} (put them in .env.local or export them).`);
const sandbox = e.HUBTEL_ENV.trim().toLowerCase() === "sandbox";
const base = (e.HUBTEL_STATUS_BASE_URL?.trim() || (sandbox ? "https://developers.hubtel.com/sandbox/v1/api-txnstatus" : "https://api-txnstatus.hubtel.com")).replace(/\/+$/, "");
const url = `${base}/transactions/${encodeURIComponent(e.HUBTEL_COLLECTION_ACCOUNT.trim())}/status?clientReference=${encodeURIComponent(reference)}`;
const auth = "Basic " + Buffer.from(`${e.HUBTEL_API_ID.trim()}:${e.HUBTEL_API_KEY.trim()}`).toString("base64");

console.log(`Environment : ${sandbox ? "SANDBOX" : "PRODUCTION"}${e.HUBTEL_HTTP_PROXY_URL ? "  (via proxy)" : "  (direct, from this machine's own IP)"}`);
if (args["show-url"]) console.log(`URL         : ${url}`);
let res;
try {
  res = await request(url, { headers: { Authorization: auth, Accept: "application/json" }, proxy: e.HUBTEL_HTTP_PROXY_URL?.trim() || undefined });
} catch (err) {
  fail(`Could not reach Hubtel: ${err.message}. Check your internet, the proxy address, and that this IP is allow-listed.`);
}
let parsed; try { parsed = JSON.parse(res.text); } catch { parsed = null; }
console.log(`HTTP status : ${res.status}`);
console.log(parsed ? JSON.stringify(maskPersonal(parsed), null, 2) : res.text.slice(0, 500));

const hint = { 200: e.HUBTEL_STATUS_BASE_URL ? "The address you configured answered (HUBTEL_STATUS_BASE_URL is set, so this is NOT necessarily Hubtel)." : "Hubtel answered. This is a REAL status-check response (personal details masked above).", 401: "401: the API ID/Key are wrong, or this IP is not allow-listed.", 403: "403: this IP is probably not allow-listed with Hubtel yet. Send it to your Hubtel Retail Support Executive.", 404: "404: Hubtel does not know that reference for this collection account (check the account number and the reference)." }[res.status];
if (hint) console.log(`\n${hint}`);
if (args.save && res.status === 200 && parsed) {
  mkdirSync("uat-samples", { recursive: true });
  const file = `uat-samples/status-check-${reference}.json`;
  writeFileSync(file, JSON.stringify({ capturedAt: new Date().toISOString(), environment: sandbox ? "sandbox" : "production", httpStatus: res.status, response: maskPersonal(parsed) }, null, 2));
  console.log(`Saved: ${file}`);
}
process.exit(res.status === 200 ? 0 : 2);
