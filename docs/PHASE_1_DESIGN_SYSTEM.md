# Plants & Pure — Phase 1 design system

This document is the handover contract for the visual foundation. Phase 1 changes the reusable visual layer only; it does not change product data, routes, checkout, hero content, carousel behavior, timeline content, or footer information architecture.

## Source files

- `src/styles.css` — semantic CSS custom properties, local fonts, base accessibility rules, type utilities, layout utilities, motion preferences, and compatibility aliases.
- `src/lib/theme.ts` — theme type, storage key, flash-free boot script, system preference helpers, and DOM application functions.
- `src/components/providers/ThemeProvider.tsx` — React theme state context for future consumers.
- `src/components/site/ThemeToggle.tsx` — the existing theme control, now backed by `ThemeProvider`.
- `src/components/ui/button.tsx` — shared button variants and interaction states.
- `src/routes/__root.tsx` — provider placement and pre-paint boot script registration.

## Colour tokens

Light mode uses `--background: #F6EBDD`, `--surface-subtle: #FFF9F0`, `--forest-green: #193B28`, `--brand-red: #BC0203`, `--text-primary: #17291D`, `--text-secondary: #62665D`, `--border: #DDD5C8`, and `--white: #FFFFFF`.

Dark mode is intentionally distinct: `--background: #0B0E13`, `--surface: #141A18`, `--surface-elevated: #1B211F`, `--dark-text: #F5EFE5`, `--dark-text-muted: #B8B8AD`, `--dark-sage: #A6BE9D`, `--dark-green: #244A35`, `--dark-red: #E06459`, and `--dark-border: #303833`.

Components should consume semantic utilities such as `bg-background`, `bg-surface`, `bg-primary`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-accent`, and `ring-ring`. Do not add hex values to components. Existing `pepper`, `sage`, `forest`, `night`, and `lime` utility names remain as compatibility aliases while later phases migrate component markup.

## Typography

Two self-hosted variable families only (no Google Fonts requests, both preloaded in `__root.tsx`):

- **Playfair Display** (`font-display`, 400–900 + italic) — hero headlines, section headings, brand storytelling. Headings default to weight 500, balanced wrapping.
- **Manrope** (`font-sans`, 200–800) — navigation, product names and descriptions, buttons, body, captions, metadata. Body never below 400.

| Utility | Use | Size | Weight / leading / tracking |
| --- | --- | --- | --- |
| `type-hero` / `text-display` | Hero statement | clamp 44→96px | 500 / 1.0 / -0.03em |
| `type-page` / `text-h1` | H1 | clamp 36→64px | 500 / 1.05 / -0.025em |
| `type-section` / `text-h2` | H2 | clamp 30→48px | 500 / 1.1 / -0.02em |
| `type-sub` / `text-h3` | H3, subheadings | clamp 22→30px | 500 / 1.2 / -0.01em |
| `type-lead` | Intro paragraph | clamp 17→20px | 400 / 1.6 |
| `type-body` | Body | 16px | 400 / 1.65 |
| `type-product` | Product title | 16px | 600 / 1.3 |
| `type-product-desc` | Product description | 15px | 400 / 1.55, muted |
| `type-button` | Buttons | 15px | 600 / 1 |
| `type-nav` | Navigation | 15px | 500 / 1 |
| `type-small` | Captions | 14px | 400 / 1.55 |
| `type-label` | Eyebrows, tags | 12px | 600, uppercase, 0.08em |
| `type-meta` | Metadata | 12px | 500 / 1.35, muted |

## Layout and interaction tokens (`@theme` in `src/styles.css`)

- Breakpoints: `sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536.
- Containers: `max-w-prose` 42rem, `max-w-content` 72rem, `max-w-page` 88rem, `max-w-wide` 100rem; `container-page` utility applies `--container-page` with fluid `--spacing-gutter`.
- Spacing: Tailwind 4px scale plus `py-section` / `section-space` (fluid 64→136px) and `px-gutter`.
- Radius: `rounded-sm/md/lg/xl` from `--radius-*-token`; buttons are pills.
- Shadows: `shadow-soft`, `shadow-lift` only.
- Motion: `--duration-fast` 120ms, `--duration-standard` 220ms, `--duration-slow` 420ms; `--ease-standard`, `--ease-settle`. `prefers-reduced-motion` collapses all motion.
- Focus: `--focus-ring-width` 2px, `--focus-ring-offset` 3px, colour `--ring` (brand red in light, sage in dark).
- Interactive states: `bg-hover`, `bg-pressed`, `bg-selected` (theme-aware tints); `bg-primary-hover`, `bg-brand-hover`.
- Extra colour utilities: `bg-surface`, `bg-surface-subtle`, `bg-surface-elevated`, `text-heading`, `text-brand`, `text-green-accent`, `text-brand-foreground`.

## Buttons (`src/components/ui/button.tsx`)

`default` (primary forest green), `outline` / `secondary` (understated outline), `text` (editorial underline), `ghost`, `pepper` (brand red, use sparingly), `inverse`, `destructive`, `link`. Sizes `sm`, `default`, `lg`, `icon`, `icon-sm`. All have hover, active, focus-visible and disabled states.

## Imagery

`img-product` = `object-fit: contain` for official packshots (never crop or stretch packaging). `img-scene` = `cover` for lifestyle photography only. Always set width/height or an aspect ratio to avoid layout shift.

## Theme state contract

`ThemeProvider` is mounted once inside the root shell. Its public state is:

```ts
type Theme = "light" | "dark";
type ThemePreference = Theme | "system";

{
  theme: Theme;
  preference: ThemePreference;
  setTheme(theme: Theme): void;
  toggleTheme(): void;
  useSystemTheme(): void;
}
```

A manual choice is stored under `pp-theme`. Without that key, the initial value follows `prefers-color-scheme`, and a later OS preference change is respected. The inline `themeBootScript` runs before the first paint and sets both `.dark` and `data-theme`, preventing a flash of the wrong appearance. Phase 2 can consume `useTheme()` from `src/components/providers/ThemeProvider` rather than creating another provider or floating control.

## Interaction and accessibility foundation

`Button` provides primary forest-green, red accent, outlined, understated, inverse, ghost, and text-link variants. All variants include hover, active, disabled, keyboard focus, and reduced-motion-compatible transitions. The global focus ring uses the semantic `ring` token. Base styles include antialiasing, semantic body color, minimum readable body sizing, `overflow-x: clip`, and `prefers-reduced-motion` handling.

Use Lucide icons already included in the project; do not add a second icon library or use emoji as UI icons. Preserve official product images and use `object-fit: contain` for packshots and `object-fit: cover` only for genuine lifestyle photography.

## Layout tokens

Use `container-page` for the shared max-width and fluid gutters, `section-space` for vertical rhythm, the radius tokens for shape, `shadow-soft`/`shadow-lift` only where elevation communicates hierarchy, and the existing responsive breakpoints (`sm`, `md`, `lg`). Mobile is a deliberate layout state, not a scaled desktop canvas. Verify at 360, 390, 768, 1024, and 1440 px.

## Future phase guidance

New components should use semantic Tailwind utilities generated from `src/styles.css` and the existing UI primitives. If a new visual decision is reusable, add a token to `:root` and `.dark` first, expose it through `@theme inline`, then consume it by semantic name. Keep brand red strategic rather than distributing it across every surface. Do not change the theme boot script, storage key, or provider placement without updating this contract.
