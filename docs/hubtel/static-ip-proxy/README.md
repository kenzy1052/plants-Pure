# Giving Hubtel a fixed IP address

**Why:** Hubtel's status-check API answers only requests coming from an IP address that Hubtel has allow-listed (up to 4 addresses). Netlify's servers change IP addresses. Without a fixed IP, our server cannot confirm payments by itself.

**What does NOT work:** Supabase Edge Functions also have no fixed outgoing IP, so moving the check there does not help.

## Option 1 — Netlify static IP (Enterprise "Private Connectivity")
Ask Netlify sales whether your plan/region offers static IPs for functions. Not verified by us; likely the most expensive option.

## Option 2 — Static-IP forward proxy service (recommended for a small shop)
1. Sign up with a static-IP proxy provider (QuotaGuard-style). Create an instance and note: the **proxy address**, port, user, password, and the **static IPs** (usually 2).
2. In Netlify variables set `HUBTEL_HTTP_PROXY_URL=http://USER:PASSWORD@PROXYHOST:PORT` (must start with `http://`; the connection to Hubtel through it is still HTTPS end to end).
3. Send the static IPs to your Hubtel Retail Support Executive for allow-listing (production, and Sandbox if they require it).
4. Test: `HUBTEL_HTTP_PROXY_URL=… node scripts/hubtel/check-status.mjs <reference>` — expect HTTP 200, not 403.
*How it works in the app:* `src/lib/server/hubtel-transport.server.ts` opens an HTTP CONNECT tunnel through the proxy and does TLS with Hubtel inside it (certificate checking stays on). Tested locally with a fake proxy and server; **not yet run through a real proxy to real Hubtel**.

## Option 3 — Your own reverse proxy on a small server with a fixed IP
Use `nginx.conf` in this folder on a VPS with a fixed IP, then set `HUBTEL_CHECKOUT_BASE_URL=https://pay-proxy.your-domain.example` and `HUBTEL_STATUS_BASE_URL=https://pay-proxy.your-domain.example/status` (adjust to your paths). You are responsible for keeping that server secure and up to date; add a secret header or IP restriction so only your Netlify app can use it. The nginx file is an **untested starting point**.

## What to send Hubtel (copy and paste)
> Hello, we are Plants & Pure (Collection Account No. ______). Please allow-list these static IPv4 addresses for our Hubtel API access (status check, and the initiate call if required): ______ . Could you also confirm (1) whether the Online Checkout initiate endpoint needs the allow-listed IP, and (2) the exact Sandbox URLs for initiate and status check. Thank you.
