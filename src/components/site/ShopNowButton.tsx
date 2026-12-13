import { Link, useRouterState } from "@tanstack/react-router";
import { ShoppingCart } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The shop entry point. Shop is no longer in the navigation, so this red button stays fixed at
 * the far right, halfway down the screen, on every page and at every scroll position.
 * It sits at z-index 99999999 so no overlapping section, sheet or sticky layer can cover it. It is rendered
 * directly under the root layout (outside <main> and every stacked sheet), so no parent stacking context
 * can trap it. While a dialog or drawer is open (Radix locks body scroll) it is hidden so it never floats over them.
 */
export function ShopNowButton() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // No button on staff screens, or on checkout where it covers the form and pulls people away from paying.
  if (pathname.startsWith("/admin") || pathname.startsWith("/checkout")) return null;

  return (
    <Link
      to="/shop"
      aria-label="Shop now"
      data-pp-shop-now
      style={{ zIndex: 99999999 }}
      className={cn(
        "type-button group fixed right-0 top-1/2 inline-flex h-12 -translate-y-1/2 items-center gap-2 rounded-l-full bg-btn-red pl-4 pr-[max(1rem,env(safe-area-inset-right))] text-white shadow-lift",
        "transition-[background-color,padding] duration-[var(--duration-fast)] hover:bg-btn-red-hover active:bg-btn-red-active hover:pl-5",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-btn-red focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "motion-reduce:transition-none print:hidden",
      )}
    >
      <ShoppingCart className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span className="whitespace-nowrap">Shop now</span>
    </Link>
  );
}
