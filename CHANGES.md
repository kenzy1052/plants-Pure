# Update 2: files to copy over the repo (same paths)

- src/components/site/ImmersiveHero.tsx + immersive-hero.css: scroll film only at 1024px and wider; phones and tablets show the finished hero
- src/components/site/RangeShowcase.tsx + growth.css: range cards are now wooden-table photos with overlay text
- src/assets/ranges/scene-spices|herbs|oils|cereals.webp (NEW)
- src/components/site/JourneyTimeline.tsx: flame travels the line, node pops on arrival, no counter
- src/components/site/Footer.tsx: subscribe block now sits just above the copyright bar; social links are one row of circles
- src/routes/index.tsx: "add to your kitchen" shop section removed
- src/routes/about.tsx: story, mission and vision paragraphs use one font size

Optional clean-up: delete the old, now-unused src/assets/ranges/{spices,herbs,oils}-{bottle,pouch}.webp files.

# Update 3: files to copy over the repo (same paths)

- src/assets/hero/hero-{320,380,640,740,1024,laptop,landscape}.webp (NEW): table hero for each screen size, including sideways phones
- src/components/site/Hero.tsx + signature.css: centred hero; rotating seal and ribbon removed
- src/components/site/Header.tsx + src/styles.css: scroll line under the navbar removed
- src/components/site/JourneyTimeline.tsx + src/styles.css: red line travels node to node, back and forth; bottom bar removed
- src/components/site/ProductDiscovery.tsx + signature.css: new arched-card carousel; selector strip removed
- src/components/site/Footer.tsx, SubscribeForm.tsx, footer.css (NEW), growth.css: new footer
- src/styles.css: adds the --gold token
- src/test/hero.test.tsx, journey.test.tsx and AGENTS.md updated

Delete: src/components/site/ScrollProgress.tsx, src/assets/hero-still-life-light.webp, src/assets/hero-still-life-dark.webp

# Update 4: files to copy over the repo (same paths)

- src/lib/nav-morph.ts (NEW): animated switch between the top bar and the floating dock
- src/components/site/Header.tsx: starts the animation; checkout is icon-only below 1024px
- src/components/site/nav/FloatingDock.tsx: starts the return animation
- src/styles.css: styles for the animation
- src/components/site/signature.css, src/routes/shop.tsx, src/routes/product.$slug.tsx: page content eases into place when the navigation changes
- AGENTS.md updated

# Update 5: hero carousel redesign

- src/assets/hero/carousel/hero-{1..4}-{340,640,720,1024,1280,1530}.webp (NEW, replaces h{n}-{w}.webp): 24 art-directed banners. The text on them is the original artwork, recomposed per screen shape and never redrawn.
- src/assets/hero/carousel/index.ts: new file names, `HERO_BREAKPOINTS`.
- src/components/site/Hero.tsx + hero-carousel.css: no text, dots or CTA over the art. Bottom-right: previous/next arrows with a "01 / 04" counter. Bottom-centre: label-less scroll cue that smooth-scrolls to `#discover-range`. Frame heights: phones 100svh below the header, tablets (720-1023, and phones held sideways) follow the art's 4:3 ratio, desktops 100svh (clamped to 0.9-1.2x the art height). Autoplay, swipe, arrow keys and reduced-motion handling kept.
- src/components/site/nav/MobileDock.tsx + signature.css: the tablet/phone dock now opens on the left.
- src/routes/index.tsx: `#discover-range` can take focus after the scroll cue.
- src/test/hero.test.tsx updated. design/hero-art/: scripts that regenerate the banners (not part of the app build).

# Update 6: navigation, Shop now button, stacked sections

- src/components/site/nav/nav-items.ts: Shop removed from `PRIMARY_NAV`; Recipes, News & Events and Operations added (after Our Story).
- src/components/site/Header.tsx: top bar renders from `PRIMARY_NAV`; Shop link and its category dropdown removed; links never wrap; Checkout is icon-only until xl so seven links fit at 1024px.
- src/components/site/nav/FloatingDock.tsx: dock now holds three destinations above Home and three below. MobileDock picks the new items up from `PRIMARY_NAV`.
- src/components/site/ShopNowButton.tsx (NEW) + src/routes/__root.tsx: fixed red "Shop now" button at the right edge, middle of the screen.
- src/components/site/ComingSoon.tsx (NEW), src/routes/recipes.tsx, news-events.tsx, operations.tsx (NEW): placeholder pages ("Page design in progress. Coming soon."). src/routeTree.gen.ts regenerated; the three pages added to the sitemap.
- src/components/site/StackedSections.tsx (NEW) + src/styles.css: hero stays put, sections slide over it. Used by src/routes/index.tsx and src/routes/about.tsx. The old unused `.pp-hero-stage` / `.pp-scroll-over` CSS is removed.
- src/test/nav.test.tsx (NEW).


# Update 7 (P&P Changes 05): Operations page and Starters & Salads recipes

- src/routes/operations.tsx: ComingSoon replaced by the Operations page.
- src/components/site/OperationsStages.tsx (NEW) + operations.css (NEW): five tabs (Sourcing, Cleaning, Processing, Distributing, Certifications), keyboard-navigable, fade-in on switch. Certifications shows the Ghana FDA logo slot and "FDA APPROVED"; `CERTIFICATIONS` is ready for more verified entries.
- src/components/site/PhotoSlot.tsx (NEW), src/lib/editorial-images.ts (NEW): photo frame with a labelled placeholder; photos are picked up by file name.
- src/lib/recipes.ts (NEW): the five Starters & Salads recipes (ingredients, method, Plants & Pure products used).
- src/routes/recipes_.$slug.tsx (NEW), src/components/site/RecipeDetail.tsx (NEW), recipe-detail.css (NEW): recipe pages at /recipes/<slug>, with previous/next and a link back to the homepage Starters & Salads section.
- src/components/site/RecipesPreview.tsx: the five Starters & Salads tiles link to their recipe page; other categories unchanged.
- src/routeTree.gen.ts: route added (regenerates itself on `vite dev` / `vite build`). src/routes/sitemap[.]xml.ts: five recipe URLs added.
- src/assets/recipes/ and src/assets/operations/ (NEW, README only): where the supplied photographs go.
- src/test/operations.test.tsx, src/test/recipes.test.ts (NEW). AGENTS.md updated.


# Update 8: recipe section (11 recipes in 3 categories)

- src/lib/recipes.ts: rewritten. Salads (6), Main Course (2: Ghanaian Waakye, Ghanaian Jollof Rice), Smoothies & Desserts (3). Replaces the five earlier Starters & Salads recipes. Adds `PRODUCT_NAMES` (full "Plants & Pure ..." names), an optional per-recipe `callouts` field (unused) and free-text times.
- src/components/site/RecipeDetail.tsx + recipe-detail.css: numbered Preparation steps, callouts above the ingredients, optional cooking/chilling/servings, previous/next within the recipe's own category.
- src/components/site/RecipesCollection.tsx + recipes-collection.css: tabs Salads / Main Course / Smoothies & Desserts; neutral placeholder card while a photo is missing (the old temporary site photos are gone).
- src/components/site/RecipesPreview.tsx + home-sections.css: homepage recipe row shows the same 11 recipes; the invented Main Course and Dessert tiles are removed.
- src/routes/recipes.tsx: description text. src/assets/recipes/README.md: the 11 photo file names.
- src/test/recipes.test.ts: rewritten (counts, titles, image names, full product names, waakye substitution note, jollof sequence, routing). AGENTS.md updated.
- Main Course revision: no video or "suggested" wording; waakye lists Plants & Pure Sorghum/Waakye Leaves Powder in place of the leaves; the jollof is "Ghanaian Jollof Rice" (slug ghanaian-jollof-rice, photo file still peri-peri-jollof-rice.webp) and uses Plants & Pure Garlic Powder, Chilli Powder and All Spice Blend with the stock cube, chopped red onions, and fuller steps.
- Photos still to add in src/assets/recipes/: spicy-chicken-salad, healthy-chicken-caesar-salad, classic-greek-salad, avocado-garden-salad, crunchy-plantain-garden-salad, cinnamon-ginger-fruit-salad, ghanaian-waakye, peri-peri-jollof-rice, pineapple-ginger-smoothie, banana-cinnamon-oat-smoothie, cinnamon-honey-baked-apples (.webp).
