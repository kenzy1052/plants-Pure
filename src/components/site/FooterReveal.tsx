import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";

/**
 * Footer reveal: the page content is an opaque layer that scrolls away to uncover the footer
 * waiting underneath it (see `html[data-pp-reveal]` in styles.css). It renders nothing.
 *
 * The footer sits fixed behind the content, so it can only be revealed when it fits inside the
 * window. When it is taller than the window (small phones, short laptop screens) the footer stays
 * in normal flow, so none of it can ever be cut off or unreachable.
 */
export function FooterReveal() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    const html = document.documentElement;
    const footer = document.querySelector<HTMLElement>(".pp-footer");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!footer) return;

    const apply = () => {
      // Measured in flow first, so the height is the footer's own, never the fixed one.
      const h = footer.offsetHeight;
      const fits = h > 0 && h <= window.innerHeight * 0.92 && !reduce.matches;
      if (fits) {
        html.style.setProperty("--pp-footer-h", `${h}px`);
        html.dataset["ppReveal"] = "true";
      } else {
        html.style.removeProperty("--pp-footer-h");
        delete html.dataset["ppReveal"];
      }
    };

    const ro = new ResizeObserver(apply);
    ro.observe(footer);
    window.addEventListener("resize", apply);
    reduce.addEventListener("change", apply);
    apply();

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", apply);
      reduce.removeEventListener("change", apply);
      html.style.removeProperty("--pp-footer-h");
      delete html.dataset["ppReveal"];
    };
  }, [pathname]);

  return null;
}
