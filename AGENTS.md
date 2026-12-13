<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

# Project rules

- Backend is the owner's EXISTING Supabase project (not Lovable Cloud); never create or alter its schema from here — business rules live in its SQL functions (create_checkout_order, apply_payment_result, claim_email…), so the app only calls them.
- Browser/public reads use `src/lib/supabase.ts` (anon key + RLS); the service-role client is created only inside server handlers (`src/lib/server/*.server.ts`) because it bypasses RLS.
- Prices, fees, stock and totals are computed by the database; the browser only sends product ids, quantities, zone and contact details — never trust client amounts.
- A payment is "paid" only after a server-side Hubtel status check says Paid (src/lib/server/payment-lifecycle.server.ts). The browser redirect and Hubtel's callback are only hints to go and ask Hubtel; "Unpaid" is never turned into failed/cancelled/expired without evidence (callback code 2001, the customer's cancel link, or our own 30-minute payment window), and a paid payment is never overwritten. The payment page never polls forever (bounded poller in src/lib/payment-state.ts).
- Products, categories and images always come from the database / Cloudinary; never hardcode or invent catalogue data. Exception: editorial photography (hero, range rail, story) is the company's own, in `src/assets/company`; `ProductImage` falls back to the matching company photo only when a product has no database image.
- No AI-generated or stock imagery anywhere — company photography only (client requirement). One exception, requested by the owner (Nov 2026): the home hero uses the table image they supplied (`src/assets/hero/`).
- All colours/typography come from tokens and `type-*` utilities in `src/styles.css`; components never use raw colour classes.
- Business facts live in `src/lib/business.ts` and must be published by the business; do not invent contact details or claims.
- tsconfig keeps strict + noUncheckedIndexedAccess but disables exactOptionalPropertyTypes and noPropertyAccessFromIndexSignature: they added friction with Supabase row typing and router search params without catching real bugs.
- Hubtel callback/return/cancel URLs are built from the APP_URL environment variable (never from the request): behind the proxy the server's request URL is an internal localhost address. Hubtel credentials are server-only env vars (HUBTEL_*); see .env.example and HUBTEL_MIGRATION_README.md.

## Design system (Phase 1)
- All colours, type, spacing and motion come from tokens in src/styles.css; components never use hex or raw palette classes. Why: light and dark must switch without touching components.
- Fonts are self-hosted in public/fonts (Playfair Display display, Manrope interface) and preloaded in __root.tsx. Why: no third-party font requests, no layout flash.
- Theme state lives only in src/lib/theme.ts + ThemeProvider (key `pp-theme`, boot script in __root head). Why: one source of truth, flash-free; Phase 2 adds the visible control via useTheme().
- Legacy Next.js files (src/app, Next-only libs) are excluded in tsconfig, not deleted. Why: preserved reference from the source project; not reachable from routes.

## Navigation (Phase 2)
- Desktop nav mode ("dock" default | "top") lives on `<html data-nav>`, set pre-paint by `navBootScript` and changed only via `setNavMode` in src/lib/nav-mode.ts (key `pp-nav-mode`); components show/hide with the `navtop:`/`navdock:` CSS variants. Why: no flash, no hydration mismatch, switching never reloads or scrolls.
- The two switch buttons call `switchNav` in src/lib/nav-morph.ts, which animates an overlay (measured from the `data-pp-*` attributes in Header and FloatingDock) and calls `setNavMode` underneath; reduced motion switches instantly. Why: client requested the collapse, drop-and-bounce and fly-and-expand transitions.
- The primary destinations (Home, Our Story, Recipes, News & Events, Operations, Track Order, Contact) come from `PRIMARY_NAV` in src/components/site/nav/nav-items.ts; dock, top bar and mobile menu must stay in sync with it, and the dock's `SLOTS` in FloatingDock.tsx must list every non-Home entry. Why: one list, no drift. Below lg the dock is hidden and the header + overlay menu is always used.
- Shop is not in the navigation. `ShopNowButton` (src/components/site/ShopNowButton.tsx, mounted in `__root.tsx`) is a fixed red trolley + "Shop now" button on the right edge, vertically centred, on every page except /admin (owner request, Dec 2026). News & Events is a `ComingSoon` placeholder page until its design arrives; `/recipes` is the three-category recipe collection. Operations (five-stage tabs, `OperationsStages.tsx`) and the eleven recipe pages (`/recipes/<slug>`, data in `src/lib/recipes.ts`; Salads 6, Main Course 2, Smoothies & Desserts 3) are built. Photography for both is supplied by the company as named files in `src/assets/operations/` and `src/assets/recipes/` (see the README in each); a missing file shows a labelled placeholder, never stock or AI imagery. New certifications go in `CERTIFICATIONS` in `OperationsStages.tsx` only after management confirms them.

## Stacked sections (Dec 2026)
- Pages that scroll as stacked sheets (home, About) wrap their sections in `StackedSections` (src/components/site/StackedSections.tsx; rules under `.pp-stack` in styles.css). The first sheet (the hero) stays put and each later section slides up over the one before it. It is `position: sticky` with a per-sheet `top` of `min(0, window height - sheet height)` set by JS, so sheets taller than the window can still be read to the end. Why: owner asked that the hero not scroll away and that sections overlay it. New marketing pages should use it; shop, product, checkout and account pages deliberately do not (sticky filters, buy bars and forms).

## Hero (Phase 3, carousel redesign Nov-Dec 2026)
- Home uses `Hero` (full-width 4-slide carousel, `hero-carousel.css`) followed by `#discover-range` in `src/routes/index.tsx`. No HTML text sits over the art: only the bottom-right arrows + "01 / 04" counter and a label-less scroll cue. Why: the headlines are printed in the owner's banners and must never be cropped, doubled or restyled.
- `<picture>` serves 24 art-directed banners from `src/assets/hero/carousel/` (340/640 portrait, 720 4:3, 1024/1280/1530 landscape; sideways phones and short phones get matching sources). Phones and desktops use a 100svh frame, tablets follow the art ratio. `design/hero-art/` regenerates the banners from the supplied PNGs by recomposition only (no image generation).
- The phone/tablet dock (`MobileDock`) opens on the left; the desktop dock was already on the left.

## Product discovery (Phase 4)
- Discovery uses uniform background-removed transparent PNG cutouts of the existing company bottles (`src/assets/company/cutouts/*.png`), tilted in 3D with depth shadows and circular tinted hover/tap info discs; exact normalized pack-name matches enrich them with published catalogue rows, never guessed slugs or claims. Why: all 13 company products float at uniform scale without studio boxes while keeping live catalogue data accurate.
- The home loader reuses the anonymous catalogue query; failures preserve editorial photos with an explicit unavailable-details state. Why: catalogue outages must not remove the homepage or fabricate stock.
- ProductDiscovery is a single endless row of arched cards driven by `--x`/`--ad` CSS vars, without duplicate DOM and without a thumbnail selector (owner request); all pause reasons are combined before auto-advance. Why: drag, keyboard focus, hover, manual pause and visibility controls share one motion authority.

## Company storytelling (Phase 5)
- Home and About share CompanyStory, BrandValues and JourneyTimeline, reading only BUSINESS content; undated studio photos support the story, never individual historical milestones. Why: factual content and values cannot drift or imply undocumented events.
- JourneyTimeline moves a red line node to node (glow, 1s pause), ping-ponging between 2020 and 2026 while in view, with roving-focus year tabs, Play/Pause, Previous/Next and reduced-motion pause. No separate progress bar and no page scroll-progress line (owner request).

## Signature experience (Phase 6)
- Hero, product orbit, mobile side dock, shop and product stage styles live in `src/components/site/signature.css`, imported by the components that use them. Why: keeps the large styles.css stable and each effect easy to find.
- Below lg the header shows logo, an icon-only checkout button, account and a morphing hamburger; the hamburger unfolds `MobileDock` (icons with labels, scrollable) under it instead of a full-screen menu. Why: client requested the dock pattern on phones.
- Product page: inline quantity + add-to-cart from lg up, StickyBuyBar only below lg. Why: avoids two buy controls on desktop.

## Recipes (Dec 2026)
- All recipe content lives in `src/lib/recipes.ts`; the homepage row (`RecipesPreview`), the `/recipes` grid (`RecipesCollection`), the detail page (`RecipeDetail`) and the sitemap all read from it. Categories: Salads, Main Course, Smoothies & Desserts.
- A Plants & Pure product is always written in full ("Plants & Pure Garlic Powder"), via `PRODUCT_NAMES`; product lines set `product` and omit `item`. `src/test/recipes.test.ts` fails if a product name is shortened. "Thyme powder" and "Chilli powder" are named in the owner's brief but are not in `STUDIO_RANGE`, so they show as text without a photo or shop link until added there.
- The two Main Course recipes (Ghanaian Waakye, Ghanaian Jollof Rice) were written from the owner's cooking videos, but visitors never see the videos: recipe text must not mention them or call quantities "suggested". In the waakye, Plants & Pure Sorghum/Waakye Leaves Powder is listed in place of the traditional leaves (no leaves line). The jollof photo keeps the file name `peri-peri-jollof-rice.webp`.
- Photos are picked up by name from `src/assets/recipes/<slug>.webp`. A missing photo shows a neutral placeholder (cards and page), never stock or unrelated imagery.

## Delivery map (Dec 2026, BikesDrop work in progress; see AI_HANDOVER.md)
- `DeliveryLocationPicker` (src/components/checkout) collects the destination; `checkDestination` in src/lib/delivery-draft.ts wraps the shared validator in src/lib/delivery.ts. Why: one rule set for browser and server.
- Leaflet is imported only inside an effect in `DeliveryMap`. Why: it touches `window` on import and would break server rendering.
- Place search goes through the server (`searchDeliveryPlaces` -> src/lib/server/geocode.server.ts), runs only on submit, and is off until GEOCODER_URL is set; the public nominatim.openstreetmap.org and photon.komoot.io hosts are refused. Why: their usage policies forbid this use (autocomplete, vibe-coding platforms, demo-only), and any provider key stays server-side.
- BikesDrop endpoints are added only from the official docs. Booking happens once, after Hubtel confirms payment, via the atomic `ready_to_book -> booking` claim on order_deliveries.
