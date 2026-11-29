# Plants & Pure — Phase 5 handover

## Result
Reader-paced editorial storytelling now connects Home and Our Story. The six supported chapters remain intact; EATHI values retain their exact existing names and descriptions. Phase 1–4 systems and shopping logic are unchanged.

## 1. Files inspected
- `src/styles.css`, `src/lib/theme.ts`, `src/lib/nav-mode.ts`, theme provider and navigation files.
- Home, About and content-route metadata; `Hero`, `ProductDiscovery`, discovery data helpers, `Reveal`, `Parallax`.
- `src/lib/business.ts`, company photography index and studio/flat-lay photographs.
- Existing `JourneyTimeline`, `growth.css`, Button, tests, phase handovers, AGENTS and roadmap.

## 2. Files modified
- `src/components/site/JourneyTimeline.tsx`
- `src/components/site/growth.css` — removed obsolete journey-only styles; other section styles preserved.
- `src/routes/index.tsx`, `src/routes/about.tsx`
- `src/styles.css` — scoped Phase 5 styles using existing semantic colours.
- `AGENTS.md`, `roadmap.md`

## 3. Files created
- `src/components/site/CompanyStory.tsx`
- `src/components/site/BrandValues.tsx`
- `src/test/journey.test.tsx`
- `docs/PHASE_5_REPORT.md`

## 4. Existing chronology reviewed and retained
| Year | Existing milestone |
| --- | --- |
| 2020 | A dream begins — home-kitchen beginnings |
| 2021 | Growing together — range and customer expansion |
| 2022 | Reaching every doorstep — nationwide delivery |
| 2023 | Lifting other women up — women empowerment initiative |
| 2024 | Deeper, richer, still pure — oils and wellness expansion |
| 2026 – Present | The next chapter — refreshed online presence and cereals on the way |

All headings and descriptions read directly from the unchanged `BUSINESS.journey` source. No 2025 chapter was added. Aspirational cereals wording remains aspirational, not a claim of current availability.

## 5. Timeline design and interaction
Full four-digit year selectors precede a prominent editorial year and one readable chapter. Desktop uses a two-column composition; mobile uses six touch-friendly selectors in two rows and a stacked chapter. Selection is immediate, with only a short entrance transition. Previous/next controls stop at the endpoints. Arrow keys move and focus the active year; Home/End reach first/last. No autoplay, flame effect, odometer, swiping requirement or scroll hijacking remains. Hidden chapters reserve the tallest chapter's footprint, eliminating chapter-switch height changes.

## 6. Assets
Reused `src/assets/company/flatlay-pouches.webp`, showing the genuine rosemary, garlic and cinnamon pouch range. Existing product photography remains natural, without colour filters or distortion. No new images, stock photographs or generated historical representations were added. There are no identified archival event images or founder portraits in the available company assets, so the dated journey is typography-led.

## 7. Company story
Home and About share an editorial photograph, source-based origin and growth paragraphs, founding date and founder. About retains all three existing story paragraphs and the company purpose, vision and community descriptions. Spices are the primary introduction; herbs and natural oils remain part of the offering. “Healthy living on the go” remains the tagline. No business facts or catalogue data were changed.

## 8. EATHI
Shared editorial rows preserve exactly: Excellence, Authenticity, Trust, Health & Wellness, Innovation. All original explanations are retained. Initials accompany the names rather than replacing them; no oversized icon-card collection is used.

## 9. Themes
Existing theme controls and providers remain authoritative. Journey and values use existing heading, brand, background, muted-text and border roles. Home's old red-gradient story block is replaced with a quiet theme-aware section. About's purpose/community content uses unframed editorial columns rather than decorative cards.

## 10. Browser verification
Chromium checks completed at 320×568, 424×719, 667×375 landscape, 768×1024, 1440×1000 and 1920×1080. Both light and dark journey states were captured; About and EATHI captures were reviewed across these sizes. No horizontal page overflow or console/page errors occurred. Journey height stayed constant for every chapter at each size. Top-navigation and floating-dock modes were exercised. Physical devices were not tested.

## 11. Accessibility
Year tabs use roving focus, selected-state semantics and linked panels. Keyboard focus follows Arrow/Home/End selection. Buttons are the existing design-system controls with descriptive accessible names; arrow controls also have titles. Full years remain visible on phones. Story photography has descriptive alt text. H1 remains unique on each page. Reduced motion removes the chapter entrance animation. No essential information relies on hover. Automated tests and browser checks do not substitute for a full assistive-technology audit.

## 12. Performance and prior-phase integration
No dependencies or image assets were added. Story photographs declare dimensions, lazy loading and asynchronous decoding. Timeline no longer has autoplay timers, intersection observers or travel effects. Existing sticky hero remained anchored at mid-scroll; its Explore Our Range link worked. Discovery movement and manual pause were exercised; reduced motion disables its automatic movement. Shopping, checkout, backend, navigation implementation and footer were not modified.

## 13. Tests and build
- Full Vitest suite: 6 files, 29 tests passed.
- New tests assert the six supported dates, absence of 2025, chapter selection/endpoints and keyboard focus.
- Preview compilation/typecheck: latest recorded result `build OK` after correcting a literal-union test typing issue.
- Existing website was opened successfully before implementation; initial compilation log was clean.
- No separate manual production build was run: platform compilation/typechecks provide the available build signal. Published production behaviour remains untested.
- Content-route metadata audit found existing app-specific titles/descriptions, Open Graph title/description/type and Twitter card tags. Bundled story photographs have no absolute URL, so no placeholder social-image tags were added.

## 14. Remaining limitations / Agent 6
History is preserved from the existing website's source of truth. The original cited company-profile DOCX is not available in the project for independent verification of milestones or wider claims. No missing history or archival images were invented. Owner-supplied dated photographs could enrich future chapters after verification. The Phase 4 catalogue limitations remain unchanged. Existing hero imagery is untouched by Phase 5.

## Updated source delivery
`Plants-Pure-Phase5.zip` contains current source, company assets, self-hosted fonts, tests, configuration, lockfile and all phase handovers. It excludes repository metadata, installed dependencies, build output, caches and private environment files. Extract, run `bun install`, then `bun run dev`; restore private runtime settings securely following `docs/ENVIRONMENT.md`. No credentials are included. The ZIP includes all Phase 4 work as well as Phase 5.
