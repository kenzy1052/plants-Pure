# Phase 4 — Product discovery handover

## Result
The home discovery area now combines the previous category cards and studio loop into one editorial product rail. It follows the existing cream/forest/red and coal/cream themes, with original company photography and no carousel arrows, pagination, prices or shopping-cart controls.

## Files inspected
- `AGENTS.md`, `package.json`, `tsconfig.json`, `src/router.tsx`.
- `src/styles.css`, `src/lib/theme.ts`, `src/lib/nav-mode.ts`, and Phase 2 header/dock navigation (handover inspection).
- `src/components/site/Hero.tsx`, `RangeShowcase.tsx`, and `src/routes/index.tsx`.
- `src/assets/company/index.ts`, company studio photos, range cutouts and existing hero asset inventory.
- `src/lib/catalogue.ts`, legacy `src/lib/catalogue/data.ts`, `src/lib/types.ts`, `src/lib/supabase.ts`, and public connection configuration.
- `src/components/shop/ProductCard.tsx`, `src/components/ui/button.tsx`, `src/routes/shop.tsx`, and `src/routes/product.$slug.tsx`.
- Existing tests and content-route metadata; preview build diagnostics.

## Files modified
- `src/routes/index.tsx`: public catalogue loader and single discovery section; preserved hero stage and scroll-over wrapper.
- `src/styles.css`: isolated Phase 4 rail sizing, layout and description transitions, using existing semantic tokens.
- `package.json`, `bun.lock`: added `embla-carousel-auto-scroll` 8.6.0 alongside existing Embla React 8.6.0.
- `AGENTS.md`: documented editorial/catalogue separation and single-instance motion ownership.
- `src/routes/admin.tsx`, `src/routes/testimonials.tsx`, `src/routes/unsubscribe.tsx`, `src/routes/product.$slug.tsx`: filled missing required page metadata only; no shopping or permission changes.

## Files created
- `src/components/site/ProductDiscovery.tsx`.
- `src/lib/discovery.ts`.
- `src/test/discovery.test.ts`.
- `roadmap.md`.
- This handover report.

## Product assets and sources
Reused the existing 13-item `STUDIO_RANGE` from the company's photography module: cinnamon, garlic, curry, ginger, white pepper, black pepper, all spice, anise, rosemary, cloves, onion, sorghum/waakye leaves, and virgin coconut oil. The original images and packaging were not edited or regenerated.

The existing anonymous catalogue query supplies published product names, slugs, taglines, categories and approved-account Cloudinary images. Exact normalized title matches attach a catalogue record to a studio pack. The published Cinnamon Powder image comes from its database image row and retains its pouch packaging. Studio-only entries keep their verified pack names and shop-search destinations, without guessed categories or descriptions.

**Current live catalogue limitation:** only Cinnamon Powder (`cinnamon-powder`) was published during inspection. The other studio entries are editorial photography, not claims of purchasable inventory. Herb and oil product-detail links/descriptions require the owner to publish corresponding records in the existing catalogue. Nothing was seeded or changed in the database.

## Section design
Heading: **Discover our range**.

Introduction: “From everyday cooking essentials to natural oils and herbs, discover quality products thoughtfully brought together by Plants & Pure.”

An unframed full-width rail contains large, uncropped product photographs, readable names and available category labels. A small pause/play control sits beside the introduction. A bottom divider carries “Spices · Herbs · Oils” and **Explore All Products**, linking to `/shop`.

Original black-background studio photographs remain on dark photographic stages in both themes; no inversion, darkening filter or fabricated cutout is applied. Multiple products are visible on desktop, with a substantial product and the next item visible on mobile. Supplementary information occupies reserved space below each product, so it does not change the page height.

## Continuous loop
One Embla carousel uses looped slide recycling and the matching Auto Scroll plugin at a restrained constant speed. Original slides are repositioned instead of duplicating the DOM; assistive technology sees each product once. No React updates run on each animation frame. Resize/reinitialization uses the same motion policy.

## Pause and resume
All pause reasons are combined: pointer anywhere within the discovery section, keyboard focus, active drag/touch, an opened tap description, manual pause, reduced motion, off-screen section, or hidden browser tab. Clearing one reason cannot override another. Hover leave resumes the existing location, never resets to the beginning. Manual pause persists after pointer/focus leaves.

Plugin play/stop state is read after the plugin's event completes. The carousel instance and event listeners are cleaned up on unmount; visibility and media observers are also removed.

## Descriptions and mobile
- Mouse hover and keyboard-visible focus reveal supplementary information with a restrained opacity/upward entrance.
- Published entries show their actual catalogue tagline and category, with **View Product** to the existing detail page.
- Studio-only entries reveal **Explore in Shop**, using the existing exact search term; no unsupported benefits or health claims are supplied.
- Touch users tap a product to open, tap again or use the close icon to dismiss, and drag/swipe the rail. Active touch stops automatic motion. Keyboard Escape dismisses the current description.
- Reduced motion disables automatic movement and looping; dragging and keyboard focus still browse the stable rail.

## Accessibility and performance
Semantic section heading, product list, named buttons, `aria-expanded`/`aria-controls`, hidden inactive descriptions, keyboard focus indicators, and clear links are retained. Product images use contain behavior and async decoding; existing local WebP photographs are small and Cloudinary delivery is optimized to 520px with automatic format/quality and fit. Off-screen images lazy-load. There is no second cart, catalogue or product-detail route.

## Testing and build results
- Baseline preview build was healthy before implementation.
- Final automated test run: **25 passed across 5 files**, including 13 discovery accuracy/pause-rule tests and existing hero, routing, pricing and origin tests.
- Latest preview build diagnostics: **build OK**. No manual production build was run; the platform build/typecheck harness validated the changes.
- Live Playwright verification used the real anonymous catalogue, not mocked/demo rows. Clicking View Product navigated to `/product/cinnamon-powder`, and the destination rendered its **Cinnamon Powder** heading.
- Verified entire-section hover pause, resume, keyboard pause/reveal, manual pause preservation, touch tap/open/close, touch dragging, and reduced-motion stability/keyboard browsing.
- Observed more than one complete actual-speed loop revolution: original slides recycled, at least four slides intersected the desktop viewport throughout, and no empty intervals occurred.
- Viewports: 320×568, 390×844, 424×719, 768×1024, 1024×768, 1440×1000, 1920×1080, and 667×375 landscape. Both themes and both desktop navigation modes were exercised. No horizontal page overflow or broken visible images; no page errors in these checks.
- Existing hero headline, CTA anchor and sticky scroll-over structure remain unchanged; existing hero tests pass.

## Outstanding issues / boundaries
- Only one live product currently supports its own detail link and catalogue description. The wider studio range intentionally links to Shop searches that may currently return no products.
- Physical devices, screen-reader software and a long-duration memory profile were not tested. Listener/observer cleanup was inspected; no memory-leak guarantee is claimed.
- Image lazy loading means off-screen photographs may remain unloaded until approaching the viewport, by design.
- This phase does not alter hero imagery, navigation, theme provider, business facts, catalogue schema, checkout, timeline, footer or Shop design. Original unused range components remain available as reference.

Ready for Agent 5 within these catalogue-content limitations.