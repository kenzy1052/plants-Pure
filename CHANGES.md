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
