import { Children, useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Stacked-sheet scrolling. Every direct child is a "sheet": it scrolls into view, then stays put
 * while the next sheet slides up and covers it, like pages laid one on top of another. The first
 * sheet (usually the hero) therefore never scrolls away; what comes after overlays it.
 *
 * It is pure CSS position: sticky plus one measured value per sheet. A sheet pins when its bottom
 * edge reaches the bottom of the window (top = window height - sheet height, never below 0), so
 * sheets taller than the window can still be read to the end before the next one covers them.
 * Until the first measurement the page lays out normally, so there is no flash and no-JS still works.
 * The rules live in styles.css under `.pp-stack`.
 *
 * Used ONLY on the homepage, for the hero and the section right after it. Everything else, and
 * every other page, scrolls normally. The last sheet is not pinned (see styles.css).
 */
export function StackedSections({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;

    const measure = () => {
      const vh = window.innerHeight;
      for (const el of Array.from(root.children) as HTMLElement[]) {
        el.style.setProperty("--pp-stick", `${Math.min(0, Math.round(vh - el.offsetHeight))}px`);
      }
      root.dataset["ready"] = "true";
    };

    const ro = new ResizeObserver(measure);
    const watchChildren = () => {
      ro.disconnect();
      for (const el of Array.from(root.children)) ro.observe(el);
      measure();
    };
    // Sections may render nothing until data arrives (e.g. reviews), so follow the child list too.
    const mo = new MutationObserver(watchChildren);
    mo.observe(root, { childList: true });
    window.addEventListener("resize", measure);
    watchChildren();

    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", measure);
      delete root.dataset["ready"];
    };
  }, []);

  return (
    <div ref={ref} className={cn("pp-stack", className)}>
      {Children.toArray(children).map((child, i) => (
        <div key={i} className="pp-sheet">
          {child}
        </div>
      ))}
    </div>
  );
}
