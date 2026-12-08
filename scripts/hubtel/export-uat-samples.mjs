#!/usr/bin/env node
// Collects REAL evidence for the Hubtel UAT pack from your own database: the callbacks Hubtel sent and the status-check
// answers your app recorded. Personal details (phone numbers, names, e-mails) are masked. Nothing is invented.
//
// Usage:  node scripts/hubtel/export-uat-samples.mjs [--limit 20] [--reference PP123H...] [--out uat-samples]
// Reads:  NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY — server-side secret, keep it on your machine.
import { mkdirSync, writeFileSync } from "node:fs";
import { fail, loadEnvFile, maskPersonal, parseArgs, request } from "./_common.mjs";

loadEnvFile();
const args = parseArgs(process.argv.slice(2));
const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
if (!base || !key) fail("Need NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (in .env.local or exported).");
const limit = Math.min(200, Math.max(1, Number(args.limit ?? 20)));
const out = String(args.out ?? "uat-samples");
const headers = { apikey: key, Authorization: `Bearer ${key}`, Accept: "application/json" };

async function get(path) {
  const r = await request(`${base}/rest/v1/${path}`, { headers }).catch((e) => fail(`Could not reach Supabase: ${e.message}`));
  if (r.status !== 200) fail(`Supabase answered ${r.status}: ${r.text.slice(0, 200)}`);
  return JSON.parse(r.text);
}
const ref = args.reference ? `&reference=eq.${encodeURIComponent(args.reference)}` : "";
const events = await get(`payment_events?provider=eq.hubtel&order=received_at.desc&limit=${limit}${ref}&select=id,event_type,reference,payload,processing_status,attempts,error,received_at,processed_at`);
const payments = await get(`payments?provider=eq.hubtel&order=created_at.desc&limit=${limit}${ref}&select=reference,status,amount_minor,channel,last_provider_status,callback_count,check_count,check_failures,returned_at,cancel_signalled_at,expires_at,created_at,paid_at`).catch(() => []);

const callbacks = events.filter((e) => e.event_type === "online_checkout_callback");
const checks = events.filter((e) => e.event_type === "status_check");
mkdirSync(out, { recursive: true });
const stamp = new Date().toISOString();
const write = (name, data) => writeFileSync(`${out}/${name}`, JSON.stringify(maskPersonal(data), null, 2));
write("real-callbacks.json", { exportedAt: stamp, note: "REAL callbacks received from Hubtel, personal details masked.", items: callbacks });
write("real-status-checks.json", { exportedAt: stamp, note: "Status-check answers recorded by the app (one per change of Hubtel's status), personal details masked.", items: checks });
write("payments-summary.json", { exportedAt: stamp, items: payments });
console.log(`Callbacks: ${callbacks.length}   Status checks: ${checks.length}   Payments: ${payments.length}\nWritten to ${out}/ (real-callbacks.json, real-status-checks.json, payments-summary.json)`);
if (!callbacks.length) console.log("\nNo real callbacks yet: make a Sandbox payment (see docs/hubtel/UAT_GUIDE.md), then run this again.");
