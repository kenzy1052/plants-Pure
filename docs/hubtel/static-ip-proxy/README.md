# Hubtel fixed-IP proxy (canonical document)

**Status:** code tested locally against a stand-in TLS proxy; the VPS configuration in this folder has **not** been run on a real server, and nothing has been tested against real Hubtel from the VPS yet. Steps marked *Sandbox* / *Production* below need that.

## 1. Why, and what goes through the proxy
Hubtel's Transaction Status Check (`api-txnstatus.hubtel.com`) answers only requests from allow-listed IPs ("Only requests from whitelisted IP(s) can reach the endpoint", Hubtel docs). Netlify's outgoing IPs change, so those calls leave through our VPS (`135.126.199.49`).

| Call | Goes through the VPS? |
|---|---|
| Initiate checkout (`payproxyapi.hubtel.com`) | **No.** Direct. (Hubtel's reference lists no allow-list for it; ask Hubtel to confirm, step 8.) |
| Transaction Status Check, **production** | **Yes, always.** If no proxy is set the check refuses to run (nothing is marked paid). |
| Transaction Status Check, **sandbox** | No. Direct. |
| Hubtel callbacks to us | Not applicable (inbound). They are hints only; the status check decides. |

## 2. How it works
```
Netlify function --TLS (verified)--> stunnel :8443 on VPS --> Squid 127.0.0.1:3128 --TLS to Hubtel (verified)--> api-txnstatus.hubtel.com
                  Proxy-Authorization travels inside this TLS                 CONNECT allowed only to that host, port 443
```
* Code: `src/lib/server/hubtel-transport.server.ts` (proxy connection, CONNECT, TLS to Hubtel inside the tunnel) and `hubtel.server.ts` (`send(..., viaProxy)`; only `checkTransactionStatus` passes `true`).
* The proxy URL must be `https://USER:PASSWORD@HOST:PORT`, password ≥ 24 characters. `http://` is accepted only for localhost. No fallback to a direct connection: a proxy failure leaves the payment pending, and the reconciliation job tries again.
* Errors show codes like `proxy: proxy rejected our credentials (HTTP 407)`; credentials are never logged or shown.

## 3. DNS (you must create this first)
At the DNS dashboard of **plantsandpure.com** (wherever its nameservers are managed):

| Type | Name | Value | TTL |
|---|---|---|---|
| A | `hubtel-proxy` | `135.126.199.49` | 300 |

That makes the proxy hostname `hubtel-proxy.plantsandpure.com`. Check it from your laptop: `nslookup hubtel-proxy.plantsandpure.com` must show `135.126.199.49` before you continue. (If you don't control that domain's DNS, tell me and we'll use another hostname.)

## 4. VPS setup (Ubuntu 24.04, as root). Run in order.
Replace `HOSTNAME` with `hubtel-proxy.plantsandpure.com` where it appears.
```bash
# 1. Packages
apt install -y squid apache2-utils stunnel4 certbot ufw

# 2. Firewall: SSH, 80 (only for certificate issue/renewal) and 8443 (proxy). Squid itself is not exposed.
ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 8443/tcp
ufw --force enable && ufw status

# 3. TLS certificate (needs the DNS record above)
certbot certonly --standalone -d HOSTNAME --agree-tos -m YOUR_EMAIL --non-interactive
printf '#!/bin/sh\nsystemctl restart stunnel4\n' > /etc/letsencrypt/renewal-hooks/deploy/restart-stunnel.sh
chmod +x /etc/letsencrypt/renewal-hooks/deploy/restart-stunnel.sh

# 4. Proxy password (shown ONCE; save it in a password manager; it is not stored in clear text on the VPS)
PW=$(openssl rand -hex 24)
echo "$PW" | htpasswd -iBc /etc/squid/passwd pp
chown root:proxy /etc/squid/passwd && chmod 640 /etc/squid/passwd
echo "PROXY PASSWORD (copy now): $PW"; unset PW

# 5. Squid: install squid.conf from this folder
cp /etc/squid/squid.conf /etc/squid/squid.conf.orig
nano /etc/squid/squid.conf        # delete everything, paste squid.conf from this folder, save
squid -k parse                    # must end without ERROR
systemctl enable --now squid && systemctl restart squid

# 6. stunnel: install stunnel.conf (with HOSTNAME replaced)
nano /etc/stunnel/hubtel-proxy.conf   # paste stunnel.conf from this folder
systemctl enable --now stunnel4 && systemctl restart stunnel4
```
The `ufw` rules above leave SSH open; keep using SSH keys and consider disabling password logins for root later.

## 5. Check services and logs
```bash
systemctl status squid stunnel4 --no-pager
ss -tlnp | grep -E '3128|8443'        # 3128 must say 127.0.0.1, 8443 0.0.0.0
tail -f /var/log/squid/access.log      # one line per tunnel: user, destination, result
tail -f /var/log/stunnel4/hubtel-proxy.log
systemctl is-enabled squid stunnel4    # both must say enabled (they start again after a reboot)
```

## 6. Prove the outgoing IP is 135.126.199.49
```bash
curl -4 -s https://api.ipify.org; echo          # the VPS's own IPv4 (direct, not through the proxy)
```
To prove it *through the proxy*, temporarily uncomment the two `ipcheck` lines in `squid.conf`, run `systemctl reload squid`, then:
```bash
read -rsp 'Proxy password: ' PW; echo           # typed silently, not saved in shell history
curl -s --proxy "https://HOSTNAME:8443" --proxy-user "pp:$PW" https://api.ipify.org; echo
unset PW
```
It must print `135.126.199.49`. **Then comment the two lines out again and `systemctl reload squid`.** Also confirm the proxy refuses other sites: the same command with `https://example.com` must fail (`403`).

## 7. Netlify configuration
Site configuration → Environment variables (Production, and make sure **Functions** scope is included):

| Variable | Value |
|---|---|
| `HUBTEL_HTTP_PROXY_URL` | `https://pp:PROXY_PASSWORD@HOSTNAME:8443` |
| `HUBTEL_ENV` | `sandbox` for now |
| `APP_URL`, `PAYMENT_RECONCILE_SECRET` | already set; both must be visible to **Functions** (the scheduled job reads them) |

`HUBTEL_ALLOW_DIRECT_STATUS=true` exists only for hosting that has its own fixed IP: do **not** set it on Netlify. Deploy again after any change.

## 8. What to send Hubtel (your Retail Systems Engineer)
> Hello, we are Plants & Pure, Collection Account No. ______. Please allow-list this static IPv4 address for the Transaction Status Check API (`api-txnstatus.hubtel.com`), for Production (and Sandbox if required): **135.126.199.49**. Please also confirm (1) that Online Checkout initiate (`payproxyapi.hubtel.com`) needs no allow-listing, and (2) the Sandbox URLs for initiate and status check. Thank you.

Hubtel allows up to 4 addresses per service.

## 9. Sandbox tests (Sandbox keys, `HUBTEL_ENV=sandbox`)
Hubtel's sandbox has fixed test numbers (source: developers.hubtel.com/docs/testing). Pay a small order on the Netlify site with each, choosing Mobile Money on the Hubtel page:

| Number | Hubtel simulates | What OUR site must do |
|---|---|---|
| `233240000001` | Approved | Order paid once, Telegram alert, email |
| `233240000002` | Insufficient funds | Payment page: "not enough funds…" plus Hubtel's wording; order stays unpaid |
| `233240000003` | Customer declines | Failed page with a retry button |
| `233240000004` | No response | After ~5 minutes: "timed out"/expired; unpaid |
| `233240000005` | Success, callback LOST | Order becomes paid within ~1–5 minutes through the reconciliation job (the status check) |
| `233240000006` | Duplicate callback | Paid exactly once, stock reduced once |
| `233240000007` | Pending callback after success | Stays paid |
| `233240000008` | Not a mobile-money wallet | Hubtel rejects it; no order is paid |
| Cards `4000 0000 0000 0002` / `…0010` | Approved / declined | Same as 001 / 003 |

Failure rehearsals: set `HUBTEL_SIMULATE` in Netlify to `timeout`, `500`, `503`, `rate_limit` or `slow:4000` (sandbox only), redeploy, try to pay: checkout must show a calm message and never a paid order. Remove the variable afterwards.

### Hubtel's Integration Check (Workbench → Webhooks → Integration checks)
Hubtel's check sends synthetic callbacks that our per-payment secret can't match, so for the check only:
1. Make a secret: `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`
2. Netlify: `HUBTEL_CERTIFICATION_TOKEN=<that secret>` (sandbox only; it can only acknowledge, never touch an order). Redeploy.
3. In Workbench use this callback URL: `https://plantspure.netlify.app/api/public/webhooks/hubtel/<that secret>`
4. Run the check. Do the 233240000002 and 233240000005 payments (above) first so Hubtel can see them.
5. The optional "fulfilment lookup" route (`HUBTEL_CERTIFICATION_ROUTE=true`) returns our real stored result, which is 0 for Hubtel's made-up references. Leave it off for the check (it then says "not checked") and show exactly-once with number `…006` instead.
6. Afterwards remove `HUBTEL_CERTIFICATION_TOKEN`.

## 10. Production launch checklist
1. Hubtel confirms the IP is allow-listed for Production.
2. VPS steps 4–6 done; proxy test through the VPS prints `135.126.199.49`; the `ipcheck` lines are commented out.
3. Netlify: production keys in `HUBTEL_API_ID`, `HUBTEL_API_KEY`, `HUBTEL_COLLECTION_ACCOUNT`; `HUBTEL_HTTP_PROXY_URL` set; `HUBTEL_ENV=production`; redeploy.
4. Production status check test (read-only, moves no money), on the VPS: `read -rsp 'Proxy password: ' P; read -rsp 'Hubtel API key: ' K; curl -s --proxy "https://HOSTNAME:8443" --proxy-user "pp:$P" -u "API_ID:$K" "https://api-txnstatus.hubtel.com/transactions/COLLECTION_ACCOUNT/status?clientReference=ANY_REAL_REFERENCE"; unset P K`. Expect JSON from Hubtel, not `403`.
5. One real small order, paid by you. Check order paid once, alert received.
6. Watch the logs for `verification_stuck`.

## 11. Rollback
Set `HUBTEL_ENV=sandbox` and redeploy (customers can no longer pay for real: tell them first), or restore the previous Netlify variable values. To stop the proxy: `systemctl stop stunnel4 squid`. Unverified payments stay pending and are picked up by the reconciliation job when the proxy is back; nothing is lost.

## 12. Common errors
| You see | Meaning / fix |
|---|---|
| `proxy: proxy rejected our credentials (HTTP 407)` | Wrong proxy user/password in `HUBTEL_HTTP_PROXY_URL` (special characters must be URL-encoded; the generated hex password needs none) |
| `proxy: proxy does not allow this destination (HTTP 403)` | Squid ACL: only `api-txnstatus.hubtel.com:443` is allowed |
| `proxy: proxy unreachable: ...certificate...` | Certificate expired/not for this hostname: `certbot renew`, restart stunnel4 |
| `proxy: proxy unreachable: ECONNREFUSED` / timeout | stunnel/Squid down or port 8443 blocked: step 5 |
| `ip_blocked` (HTTP 403 from Hubtel) | Hubtel has not allow-listed `135.126.199.49` yet |
| `Production status checks need HUBTEL_HTTP_PROXY_URL` | Production without a proxy: set it (step 7) |

## 13. When a payment does not go through: what the customer sees
Hubtel's own wording is stored with the payment and shown on the payment page, with advice (`explainFailure` in `src/lib/payment-state.ts`). A failure is only shown once the status check confirms *Unpaid*, so it needs the allow-listed IP in production.

| Hubtel says (callback code / description) | Customer sees |
|---|---|
| 2001, insufficient funds / limit reached | Not enough funds or a limit was reached; top up or use another number/card |
| 2001, wrong or no PIN | The PIN was missing or wrong; try again |
| 2001, USSD session timeout / not approved in time | The approval prompt timed out; try again and approve quickly |
| 2001, card declined | Card declined by the bank; try another card or mobile money |
| 2001, FRI not found / wrong number or channel | That number can't be charged; check it matches the network |
| 2001, payment processor error | Network problem; try again in a few minutes |
| 0005 (state unknown) | Never treated as failed: stays "confirming" until the status check decides |
| 4000 / 4070 when starting | "Details not accepted" / "can't process this amount"; contact us |
| Customer cancels or leaves | "Payment cancelled", then a retry button (after the status check confirms nothing was charged) |
| Status check blocked (403 / timeout, IP not allow-listed yet) | Payment stays "confirming"; it is rechecked every few minutes and settles by itself once Hubtel approves the IP. Nothing needs redeploying |
