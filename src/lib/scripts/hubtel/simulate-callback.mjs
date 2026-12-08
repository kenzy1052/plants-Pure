#!/usr/bin/env node
// *** LOCAL DEVELOPMENT ONLY — THIS IS A SIMULATION, NOT A REAL HUBTEL CALLBACK. ***
// It posts a made-up callback (in Hubtel's documented PascalCase shape) to YOUR app so you can watch what the app does.
// Do NOT send these to Hubtel as UAT evidence: Hubtel wants real callbacks. The app never trusts a callback anyway:
// it saves it, then asks Hubtel's status check, and only that answer can mark an order paid.
//
// Usage:  node scripts/hubtel/simulate-callback.mjs PP123H0a1b2c3d4e5f --code 2001 [--url http://localhost:3000] [--amount 25.00]
//   --code  0000 (says paid) | 2001 (says failed) | 0005 (unknown state)   default 2001
// Reads HUBTEL_CALLBACK_SECRET (same value the app uses) to build the secret callback address.
import { createHmac } from "node:crypto";
import { fail, loadEnvFile, parseArgs, request } from "./_common.mjs";

loadEnvFile();
const args = parseArgs(process.argv.slice(2));
const reference = args._[0];
if (!reference) fail("Give the payment reference.");
const secret = (process.env.HUBTEL_CALLBACK_SECRET ?? "").trim();
if (secret.length < 32) fail("HUBTEL_CALLBACK_SECRET is missing or shorter than 32 characters.");
const base = String(args.url ?? "http://localhost:3000").replace(/\/+$/, "");
const host = new URL(base).hostname;
if (!["localhost", "127.0.0.1"].includes(host) && !args["allow-remote"]) fail("This is a simulation tool, so it only talks to localhost. Add --allow-remote only if you really mean a test deployment.");

const code = String(args.code ?? "2001");
const known = { "0000": ["Success", "Success"], "2001": ["Failed", "Failed"], "0005": ["Pending", "Unknown"] };
const [statusWord, dataStatus] = known[code] ?? ["Unknown", "Unknown"];
const token = createHmac("sha256", secret).update(`hubtel-callback:${reference}`).digest("hex").slice(0, 40); // same recipe as the app
const body = {
  ResponseCode: code,
  Status: statusWord,
  Data: { CheckoutId: `SIMULATED-${Date.now()}`, SalesInvoiceId: "SIMULATED", ClientReference: reference, Status: dataStatus, Amount: Number(args.amount ?? 1), Description: "SIMULATED CALLBACK (local test, not from Hubtel)" },
};
console.log("SIMULATION — posting a made-up callback to your app:\n" + JSON.stringify(body, null, 2));
const res = await request(`${base}/api/public/webhooks/hubtel/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch((e) => fail(`Could not reach ${base}: ${e.message}`));
console.log(`\nYour app answered HTTP ${res.status}: ${res.text.slice(0, 300)}`);
console.log("\nRemember: a callback is only a hint. Run check-status.mjs, or open /checkout/callback?reference=" + reference + ", to see what the app decided after asking Hubtel.");
