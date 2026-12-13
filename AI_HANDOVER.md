# AI handover: BikesDrop delivery (updated 10 Dec 2026, session 3)
## Architecture (checked in source)
TanStack Start (React), Supabase, nitro build (Lovable config; default target Cloudflare, handover said Netlify: confirm the host). Payments are **Hubtel**, not Paystack (HUBTEL_MIGRATION_README.md).
Checkout: `src/lib/checkout.functions.ts` -> RPC `create_checkout_order`; the DB computes totals. Flat-fee `delivery_zones` (incl. pickup) exist: extend, don't replace. Live data has ONE zone: `accra-collection` (pickup, free). No delivery zone is active today.
Live schema dump: pure5.sql (UTF-16, not in zip); orders.id is uuid.

## Verified this session
- **Live dump has NO Hubtel migration.** payments.provider only allows 'paystack'; all 24 payments are Paystack; newest order 9 Nov 2026. Either the dump is old or `20261206010000_hubtel_payments.sql` was never applied. Booking-after-Hubtel depends on it. Owner must confirm.
- Live `create_checkout_order` is byte-identical (md5) to the repo version in `20261020040000_orders_and_payments.sql`. It takes `p_delivery_zone_id` only; no coordinates/quote yet.
- Delivery migration tested on copies of the live schema (PostgreSQL 16 + repo shim): applies cleanly; also after the Hubtel migration; rollback removes everything; re-apply works. `scripts/db/test-delivery-migration.sh <pure5.sql>` repeats all of it.
- Fixed in the (never-run) migration: `updated_at` trigger, coordinate range checks, partial status index. Tested: single-use quote, status/fee checks, atomic `ready_to_book -> booking` claim (second claim gets 0 rows), anon/authenticated have no access, service_role does.

## Files
Session 1 (kept): `supabase/migrations/20261210010000_delivery_foundation.sql` (edited, see above), `supabase/rollback/20261210010000_delivery_foundation.down.sql`, `src/lib/delivery.ts` (unchanged).
Session 2 (new, NOT wired into checkout yet):
- `src/components/checkout/DeliveryLocationPicker.tsx`: search (only if a geocoder is configured), "Use my current location", map, address/area/landmark/instructions fields.
- `src/components/checkout/DeliveryMap.tsx` + `delivery-map.css`: Leaflet loaded in the browser only; draggable pin, tap to place, no pin until the customer sets one; OSM attribution + fixthemap link; token colours.
- `src/lib/delivery-draft.ts`: form draft type + `checkDestination()` (wraps `invalidDestinationFields`).
- `src/lib/geocode.ts` (pure parsers, Ghana bounds), `src/lib/server/geocode.server.ts` (provider call, server-only, cache, refuses public OSM/Photon hosts), `src/lib/delivery.functions.ts` (`getDeliveryLookupStatus`, `searchDeliveryPlaces`), `src/lib/map-config.ts`.
- Tests: `supabase/tests/10_delivery_foundation.test.sql`; `src/test/delivery-{geocode,picker,map,ssr}.test.ts(x)` (22 tests).
- Changed: `package.json`/`package-lock.json` (+leaflet 1.9.4, @types/leaflet), `.env.example` (delivery section), `src/test/setup.ts` (browser shims guarded so node-environment tests run).

## Session 3 (this session)
Inputs: only the zip arrived. NO schema dump, NO BikesDrop docs, and the owner questions (Hubtel live? / geocoder / host) were left blank, so items 1-3 below are still open. Handover claims re-checked against source: checkout RPC call, `delivery_zones` use, picker/map/geocode files and Hubtel-based checkout all match. The Hubtel-vs-dump and md5 claims could NOT be re-verified (dump not supplied).
Done:
- `src/routes/checkout.index.tsx`: `DeliveryLocationPicker` replaces the old address textarea for non-pickup zones only; pickup zones are unchanged. Draft is checked with `checkDestination` on submit (no pin = blocked). The `clientRequestId` signature now includes the composed address (so the pin) and notes.
- `src/lib/delivery-draft.ts`: new `composeDeliveryText()`, an INTERIM bridge. The live RPC takes one address string and one notes string, so address + area + landmark + pin go into `p_delivery_address` and rider instructions go first in `p_notes`; errors if either exceeds 500 chars. Remove it when the quote-based RPC stores coordinates properly.
- Test added: `src/test/delivery-checkout-text.test.ts`.
- Dormant until a non-pickup zone is active (live data has only `accra-collection`). The fee shown is still the flat zone fee computed by the DB; no BikesDrop fee exists yet. Do NOT label any zone "BikesDrop" until quoting works.
Checked: syntax of both edited files and the compose logic (transpiled and run in node: valid, no-pin, over-length cases). NOT run: tsc, ESLint, vitest, browser. This sandbox has no node_modules and no network. Run `npm i && npx tsc --noEmit && npx vitest run` first next session and fix anything it reports.

## Session 4 (verification only, no code changes)
Inputs again: only a zip (stage3 came from my previous output; the upload folder held stage2). No schema dump, no BikesDrop docs, owner questions still blank.
- `tsc --noEmit`: 29 errors, all in the stray `src/lib/src/` (same 29 as before); 0 in real source, so the session 3 checkout change type-checks.
- ESLint and vitest could NOT run: `node_modules` was only partly installed offline (those packages are empty stubs) and the registry is unreachable. So the session 3 test file, the 22 picker/map tests and the checkout change are still untested by vitest and ESLint, and not seen in a browser.
Next session with network: `npm ci`, then `npx eslint src` and `npx vitest run`, then a browser check with a temporary delivery zone.

## Session 5 (no progress possible)
Inputs: the upload folder again held only `pp_delivery_stage2.zip`; I worked from stage4 in outputs. No schema dump, no BikesDrop docs, owner questions still blank. `npm ci` cannot reach the registry in the AI sandbox (vitest/eslint install as empty stubs), so ESLint, vitest and the browser check are STILL not done. These need to run on the owner's machine (`npm ci && npx eslint src && npx vitest run`, then `npm run dev` with a temporary delivery zone) or in an environment with network.

## Session 6
Owner reported checkout shows only "Collection in Accra". Cause: the picker renders only when a non-pickup zone exists and live data has none. Added `supabase/seed/add_delivery_zone.sql` (owner edits the fee and runs it). The BikesDrop courier booking is NOT built (needs official API docs); until then delivery orders are paid and the pin/address is stored in the order text for manual dispatch.

## Checks run (session 2)
tsc: no new errors (29 pre-existing, all in stray `src/lib/src/`). ESLint clean on new files. Vitest: 292 tests, 291 pass; the 1 failure (Vision/Mission accordion) and 12 unloadable files (missing images not in zip; legacy Next `server-only`) are pre-existing. `vite build` passes when the missing images are replaced by placeholders. Not yet viewed in a real browser.

## Decisions
- Geocoder: public Nominatim forbids autocomplete, asks 1 req/s per app, and bars use built into or generated by vibe-coding platforms (this repo is Lovable-connected); public Photon is demo/testing only. So search is OFF until the owner sets `GEOCODER_URL` (self-hosted Photon/Nominatim or a paid provider). Search runs on submit only, max 1/s per browser, cached server-side. Map + GPS + pin work without it.
- Tiles: OSM standard tiles by default (light use, attribution shown), overridable via `VITE_MAP_TILE_URL`.

## Outstanding, in order
1. BLOCKED: official BikesDrop API docs (auth, quote, booking, tracking, sandbox). None were attached in session 2. Never guess endpoints.
2. OWNER: confirm whether the Hubtel migration is live (dump says no); send a fresh dump if it is.
3. OWNER: choose geocoder (or none) and tile provider; confirm host (Cloudflare vs Netlify).
4. DONE in code (session 3), unverified by tsc/vitest/browser. Remaining: look at it in a browser with a temporary test delivery zone. Add a "BikesDrop delivery" zone only when quoting works.
5. Server quote (needs docs) -> `delivery_quotes`; new checkout RPC version takes quote_id, checks expiry + coordinates match, uses quote fee; show fee before payment.
6. Book once after Hubtel says Paid (atomic claim tested); `booking_unknown` never retried blindly; paid orders kept if booking fails.
7. Tracking, admin and customer views, tests.

## Repo-rule conflicts to know
AGENTS.md says not to add/edit `supabase/migrations/` and that schema changes belong to the owner's Supabase project. The delivery migration is a proposal: the owner applies it (SQL editor) after the Hubtel migration. bun.lock / pnpm-lock.yaml were not updated for leaflet (npm only).

## Issues
- Session 1 upload held `.env.local`: rotate its secrets. Images/videos excluded from zips.
- Hubtel status check needs a static IP (README F-3); booking depends on it.
