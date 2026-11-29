import { useEffect, useRef, type CSSProperties, type RefObject } from "react";
import { Link } from "@tanstack/react-router";
import { Moon, Search, ShoppingBag, Sun } from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";
import { cn } from "@/lib/utils";
import { PRIMARY_NAV } from "./nav-items";

const tile =
  "group flex w-full flex-col items-center gap-1 rounded-2xl px-1 py-2 text-foreground/80 transition-colors duration-[var(--duration-fast)] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const bubble =
  "relative inline-flex h-10 w-10 items-center justify-center rounded-full bg-container transition-[background-color,color,transform] duration-300 ease-[var(--ease-settle)] group-hover:scale-105 group-active:scale-95";
const caption = "text-[0.625rem] font-semibold leading-tight tracking-wide text-center";

/**
 * Phone/tablet navigation: a slim vertical dock that unfolds from the hamburger button, under it on
 * the right. Icons carry their label beneath; it scrolls when the screen is short. The hamburger
 * (which becomes an X), Escape, a tap outside, or choosing a destination closes it.
 */
export function MobileDock({
  open,
  onClose,
  triggerRef,
  count,
  onSearch,
  onCart,
}: {
  open: boolean;
  onClose: (refocus?: boolean) => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
  count: number;
  onSearch: () => void;
  onCart: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>("a,button")?.focus({ preventScroll: true }));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose(true);
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || triggerRef.current?.contains(t)) return;
      onClose(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, onClose, triggerRef]);

  const tab = open ? 0 : -1;
  let i = 0;

  return (
    <div
      ref={ref}
      id="pp-mobile-dock"
      role="navigation"
      aria-label="Site menu"
      aria-hidden={!open}
      data-open={open}
      className={cn(
        "pp-mdock fixed right-[var(--spacing-gutter)] top-[calc(4.5rem+0.5rem)] z-[60] w-[4.75rem] lg:hidden",
        !open && "pointer-events-none",
      )}
    >
      <div className="pp-mdock-scroll max-h-[calc(100svh-6rem)] overflow-y-auto rounded-[1.6rem] border border-border bg-background/90 p-1.5 shadow-lift backdrop-blur-xl">
        <ul className="flex flex-col gap-0.5">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to} className="pp-mdock-item" style={{ "--i": i++ } as CSSProperties}>
                <Link
                  to={item.to}
                  tabIndex={tab}
                  activeOptions={{ exact: !!item.exact }}
                  onClick={() => onClose(false)}
                  className={cn(tile, "data-[status=active]:text-foreground [&[data-status=active]_.pp-b]:bg-primary [&[data-status=active]_.pp-b]:text-primary-foreground")}
                >
                  <span className={cn(bubble, "pp-b")}>
                    <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <span className={caption}>{item.label}</span>
                </Link>
              </li>
            );
          })}

          <li aria-hidden="true" className="pp-mdock-item mx-auto my-1 h-px w-8 bg-border" style={{ "--i": i++ } as CSSProperties} />

          <li className="pp-mdock-item" style={{ "--i": i++ } as CSSProperties}>
            <button type="button" tabIndex={tab} className={tile} onClick={() => { onClose(false); onSearch(); }}>
              <span className={bubble}><Search className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" /></span>
              <span className={caption}>Search</span>
            </button>
          </li>
          <li className="pp-mdock-item" style={{ "--i": i++ } as CSSProperties}>
            <button type="button" tabIndex={tab} className={tile} aria-label={`Cart, ${count} items`} onClick={() => { onClose(false); onCart(); }}>
              <span className={bubble}>
                <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
                {count > 0 && (
                  <span className="absolute -right-1 -top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-pepper px-1 text-[10px] font-semibold tabular-nums text-pepper-foreground">{count}</span>
                )}
              </span>
              <span className={caption}>Cart</span>
            </button>
          </li>
          <li className="pp-mdock-item" style={{ "--i": i++ } as CSSProperties}>
            <button type="button" tabIndex={tab} className={tile} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} onClick={toggleTheme}>
              <span className={bubble}>
                {theme === "dark" ? <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" /> : <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />}
              </span>
              <span className={caption}>{theme === "dark" ? "Light" : "Dark"}</span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
}
