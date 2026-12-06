import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronUp, Menu, Moon, ShoppingCart, Sun, User, X } from "lucide-react";
import { cartCount, useCart } from "@/lib/cart-store";
import { useNavMode } from "@/lib/nav-mode";
import { switchNav } from "@/lib/nav-morph";
import { useTheme } from "@/components/providers/ThemeProvider";
import { cn } from "@/lib/utils";
import { Logo } from "../Logo";
import { PRIMARY_NAV, useAccountTarget } from "./nav-items";

/** Distance between the centres of neighbouring dock buttons, in px. */
const STEP = 54;
/** Height of the expanded dock surface: Home plus three buttons above and three below. */
const SURFACE_OPEN = 60 + STEP * 6;
const SURFACE_CLOSED = 56;

/** Slot relative to the anchored centre: negative is above Home, positive below. */
const SLOTS: Record<string, number> = {
  "/recipes": -3,
  "/news-events": -2,
  "/about": -1,
  "/operations": 1,
  "/track": 2,
  "/contact": 3,
};
/** Furthest slot from Home; the open/close stagger is scaled by it. */
const MAX_SLOT = 3;

const motion = "motion-reduce:transition-none motion-reduce:delay-0";

function Tip({ label }: { label: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "type-small pointer-events-none absolute left-full top-1/2 ml-4 -translate-y-1/2 -translate-x-1 whitespace-nowrap rounded-full bg-foreground px-3 py-1.5 font-medium text-background opacity-0 shadow-soft transition-[opacity,transform] duration-200 ease-[var(--ease-settle)]",
        "group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100",
        motion,
      )}
    >
      {label}
    </span>
  );
}

/**
 * Desktop floating navigation dock (default desktop mode). A single button anchored at the
 * middle-left expands symmetrically: three destinations above Home, three below. Hidden below lg
 * and when the visitor chose the top navigation.
 */
export function FloatingDock() {
  const mode = useNavMode();
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const homeRef = useRef<HTMLAnchorElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const lines = useCart((s) => s.lines);
  const [count, setCount] = useState(0);
  useEffect(() => setCount(cartCount(lines)), [lines]);
  const account = useAccountTarget();
  const { theme, toggleTheme } = useTheme();

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) requestAnimationFrame(() => triggerRef.current?.focus());
  };

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (mode !== "dock") setOpen(false);
  }, [mode]);
  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => homeRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const switchToTop = (byKeyboard: boolean) => {
    setOpen(false);
    // The open dock folds away first, then its button flies up and becomes the bar.
    void switchNav("top", { waitMs: 430 }).then(() => {
      // Hand focus to the matching control in the top bar so keyboard users are not stranded.
      if (byKeyboard) requestAnimationFrame(() => document.getElementById("pp-use-floating-dock")?.focus({ preventScroll: true }));
    });
  };

  const hidden = !open;
  const util =
    "inline-flex h-9 w-9 items-center justify-center rounded-full bg-card text-foreground ring-1 ring-border shadow-soft transition-colors duration-[var(--duration-fast)] hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
  const reveal = (delay: number): CSSProperties => ({
    opacity: open ? 1 : 0,
    transform: open ? "none" : "scale(0.85)",
    transitionDelay: `${open ? delay : 0}ms`,
  });

  return (
    <div
      data-pp-dock
      className={cn(
        "hidden lg:block transition-[opacity,visibility] duration-500 ease-[var(--ease-settle)] navtop:invisible navtop:opacity-0",
        motion,
      )}
    >
      {/* Brand mark stays visible while the bar is replaced by the dock */}
      <Link
        data-pp-dock-chrome="logo"
        to="/"
        aria-label="Plants & Pure home"
        className="fixed left-[var(--spacing-gutter)] top-4 z-40 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Logo priority className="h-12 transition-transform duration-500 ease-[var(--ease-settle)] hover:scale-105" />
      </Link>

      {/* Account, checkout and theme stay at the top-right, opposite the brand mark. */}
      <div data-pp-dock-chrome="utilities" className="fixed right-6 top-5 z-40 flex items-center gap-2 xl:right-8">
        <Link to={account.to} aria-label={account.label} title={account.label} className={cn(util, "h-10 w-10")}>
          <User className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </Link>
        <Link to="/checkout" aria-label={`Checkout, ${count} items`} title="Checkout" className={cn(util, "relative h-10 w-10")}>
          <ShoppingCart className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          {count > 0 && (
            <span className="absolute -right-1 -top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-pepper px-1 text-[10px] font-semibold tabular-nums text-pepper-foreground">
              {count}
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
          aria-pressed={theme === "dark"}
          title="Theme"
          className={cn(util, "h-10 w-10")}
        >
          {theme === "dark" ? <Sun className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> : <Moon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
        </button>
      </div>

      <div data-pp-dock-anchor className="fixed left-6 top-1/2 z-[60] -translate-y-1/2 xl:left-8">
        <nav aria-label="Main" className="relative h-14 w-14">
          {/* Dock surface: grows equally up and down, so the centre never moves */}
          <div
            data-pp-dock-surface
            aria-hidden="true"
            className={cn(
              "absolute left-1/2 top-1/2 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary shadow-lift ring-1 ring-primary-foreground/10 transition-[height,width] duration-[420ms] ease-[var(--ease-settle)]",
              open && "w-[3.75rem]",
              motion,
            )}
            style={{ height: open ? SURFACE_OPEN : SURFACE_CLOSED, transitionDelay: open ? "0ms" : "120ms" }}
          />

          {/* Collapsed: menu button */}
          <button
            ref={triggerRef}
            type="button"
            aria-label="Open navigation"
            aria-expanded={open}
            aria-controls="pp-dock-items"
            tabIndex={open ? -1 : 0}
            aria-hidden={open}
            onClick={() => setOpen(true)}
            className={cn(
              "group absolute inset-0 inline-flex items-center justify-center rounded-full text-primary-foreground transition-[opacity,transform] duration-300 ease-[var(--ease-settle)] hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              open ? "pointer-events-none rotate-90 scale-75 opacity-0" : "rotate-0 opacity-100",
              motion,
            )}
          >
            <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            <Tip label="Menu" />
          </button>

          <ul id="pp-dock-items" className="contents">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const slot = SLOTS[item.to] ?? 0;
              const isHome = slot === 0;
              const delay = isHome ? 60 : 90 + (Math.abs(slot) - 1) * 50;
              const closeDelay = isHome ? 0 : (MAX_SLOT - Math.abs(slot)) * 35;
              return (
                <li key={item.to}>
                  <Link
                    ref={isHome ? homeRef : undefined}
                    to={item.to}
                    activeOptions={{ exact: item.exact ?? false }}
                    aria-label={item.label}
                    tabIndex={hidden ? -1 : 0}
                    aria-hidden={hidden}
                    className={cn(
                      "group absolute left-1/2 top-1/2 -ml-6 -mt-6 inline-flex h-12 w-12 items-center justify-center rounded-full text-primary-foreground/85 transition-[transform,opacity,background-color,color] duration-[380ms] ease-[var(--ease-settle)] hover:bg-primary-foreground/12 hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/70",
                      "data-[status=active]:bg-primary-foreground data-[status=active]:text-primary",
                      hidden && "pointer-events-none",
                      motion,
                    )}
                    style={{
                      opacity: open ? 1 : 0,
                      transform: open
                        ? `translateY(${slot * STEP}px) scale(1)`
                        : isHome
                          ? "rotate(-90deg) scale(0.75)"
                          : "translateY(0) scale(0.5)",
                      transitionDelay: `${open ? delay : closeDelay}ms`,
                    }}
                  >
                    <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    <Tip label={item.label} />
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* Close control, just above the dock */}
          <div className="absolute left-1/2 top-1/2" style={{ transform: `translate(-50%, calc(-50% - ${SURFACE_OPEN / 2 + 30}px))` }}>
            <button
              type="button"
              aria-label="Close navigation"
              tabIndex={hidden ? -1 : 0}
              aria-hidden={hidden}
              onClick={() => close()}
              className={cn("group relative", util, "h-8 w-8 transition-[opacity,transform,background-color] duration-300", hidden && "pointer-events-none", motion)}
              style={reveal(240)}
            >
              <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <Tip label="Close" />
            </button>
          </div>

          {/* Icon-only mode switch, centred below the dock like the close control above */}
          <div
            className="absolute left-1/2 top-1/2"
            style={{ transform: `translate(-50%, calc(-50% + ${SURFACE_OPEN / 2 + 32}px))` }}
          >
            <button
              type="button"
              onClick={(event) => switchToTop(event.detail === 0)}
              aria-label="Use top navigation"
              tabIndex={hidden ? -1 : 0}
              aria-hidden={hidden}
              className={cn("group relative", util, hidden && "pointer-events-none", motion)}
              style={reveal(260)}
            >
              <ChevronUp className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
              <Tip label="Use top navigation" />
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
