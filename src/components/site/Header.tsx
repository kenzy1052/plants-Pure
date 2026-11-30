import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronLeft, Search, ShoppingCart, User } from "lucide-react";
import { switchNav } from "@/lib/nav-morph";
import { categoriesQuery } from "@/lib/catalogue";
import { cartCount, useCart } from "@/lib/cart-store";
import { usePageTitle } from "@/lib/page-title";
import { useAuth } from "@/lib/auth";
import { isStaffRole, myProfileQuery } from "@/lib/profile";
import { cn } from "@/lib/utils";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { SearchDialog } from "@/components/shop/SearchDialog";
import { MobileDock } from "./nav/MobileDock";

function IconButton({ label, onClick, children, badge }: { label: string; onClick?: () => void; children: React.ReactNode; badge?: number }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-foreground transition-colors hover:bg-container">
      {children}
      {badge ? (
        <span className="absolute -right-0.5 -top-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand-gradient px-1 text-[10px] font-semibold text-pepper-foreground tabular-nums">
          {badge}
        </span>
      ) : null}
    </button>
  );
}

export function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const pageTitle = usePageTitle((s) => s.title);
  const pageSubtitle = usePageTitle((s) => s.subtitle);
  const lines = useCart((s) => s.lines);
  const openCart = useCart((s) => s.open);
  const { user } = useAuth();
  const me = useQuery(myProfileQuery(user?.id));
  const staff = isStaffRole(me.data?.role);
  const { data: categories } = useQuery(categoriesQuery());
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [count, setCount] = useState(0);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => setCount(cartCount(lines)), [lines]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    setMenuOpen(false);
    setShopOpen(false);
  }, [pathname]);
  const closeMenu = useCallback((refocus = false) => {
    setMenuOpen(false);
    if (refocus) requestAnimationFrame(() => menuButtonRef.current?.focus());
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const navLink = "type-nav link-line py-2 font-semibold text-foreground/85 transition-colors hover:text-foreground data-[status=active]:text-foreground";

  return (
    <>
      <header data-pp-topnav className={cn("fixed inset-x-0 top-0 z-50 w-full max-w-full overflow-x-clip transition-[box-shadow,transform,opacity,visibility] duration-500 ease-[var(--ease-settle)] motion-reduce:transition-none lg:navdock:invisible lg:navdock:-translate-y-full lg:navdock:opacity-0", scrolled && "shadow-soft")}>
        <div className={cn("relative border-b border-border backdrop-blur-xl transition-colors duration-500", scrolled ? "bg-background/85" : "bg-background")}>
          <nav
            aria-label="Main"
            className="container-page relative flex h-[4.5rem] min-w-0 items-center justify-between gap-2 sm:gap-4"
            style={{ "--g": "clamp(1rem, 0.4rem + 2.6vw, 3rem)" } as React.CSSProperties}
          >
            {/* Page title (product name) that takes over the left side of the bar once the page heading scrolls away */}
            <div
              data-pp-morph-item
              aria-hidden={!pageTitle}
              className={cn(
                "absolute inset-y-0 left-[var(--g)] right-[calc(var(--g)_+_8.75rem)] flex items-center gap-2 transition-all duration-300 ease-[var(--ease-settle)] lg:right-[calc(var(--g)_+_27rem)]",
                pageTitle ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0",
              )}
            >
              <Link to="/shop" aria-label="Back to the shop" tabIndex={pageTitle ? 0 : -1} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-container">
                <ChevronLeft className="h-5 w-5" />
              </Link>
              <div className="min-w-0">
                <p className="truncate font-display text-lg leading-tight">{pageTitle}</p>
                {pageSubtitle && <p className="type-small truncate leading-tight text-muted-foreground">{pageSubtitle}</p>}
              </div>
            </div>

            <Link data-pp-morph-item to="/" aria-label="Plants & Pure home" tabIndex={pageTitle ? -1 : 0} className={cn("shrink-0 transition-all duration-300 ease-[var(--ease-settle)]", pageTitle && "pointer-events-none -translate-y-3 opacity-0")}>
              <Logo priority className="h-11 sm:h-[3.1rem] transition-transform duration-500 ease-[var(--ease-settle)] hover:scale-105" />
            </Link>

            <ul className={cn("hidden items-center gap-5 transition-all xl:gap-8 duration-300 ease-[var(--ease-settle)] lg:flex", pageTitle && "pointer-events-none -translate-y-3 opacity-0")}>
              <li data-pp-morph-item>
                <Link to="/" activeOptions={{ exact: true }} className={navLink}>
                  Home
                </Link>
              </li>
              <li data-pp-morph-item className="relative" onMouseEnter={() => setShopOpen(true)} onMouseLeave={() => setShopOpen(false)}>
                <div className="flex items-center gap-1">
                  <Link to="/shop" className={navLink} activeOptions={{ exact: false }}>
                    Shop
                  </Link>
                  <button type="button" aria-label="Show categories" aria-expanded={shopOpen} onClick={() => setShopOpen((v) => !v)} className="rounded-full p-1 text-foreground/70 hover:text-foreground">
                    <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-300", shopOpen && "rotate-180")} />
                  </button>
                </div>
                <div
                  className={cn(
                    "absolute left-1/2 top-full w-72 -translate-x-1/2 pt-4 transition-all duration-300 ease-[var(--ease-settle)]",
                    shopOpen ? "visible translate-y-0 opacity-100" : "invisible -translate-y-1 opacity-0",
                  )}
                >
                  <div className="rounded-3xl border border-border bg-popover p-2 shadow-lift">
                    <Link to="/shop" className="flex items-center justify-between rounded-2xl px-4 py-3 hover:bg-container">
                      <span className="type-small font-medium">All products</span>
                    </Link>
                    {categories?.map((c) => (
                      <Link key={c.id} to="/shop" search={{ category: c.slug }} className="flex items-center justify-between rounded-2xl px-4 py-3 hover:bg-container">
                        <span className="type-small">{c.name}</span>
                        <span className="type-label text-muted-foreground">{c.productCount}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              </li>
              <li data-pp-morph-item>
                <Link to="/about" className={navLink}>
                  Our Story
                </Link>
              </li>
              <li data-pp-morph-item>
                <Link to="/track" className={navLink}>
                  Track Order
                </Link>
              </li>
              <li data-pp-morph-item>
                <Link to="/contact" className={navLink}>
                  Contact
                </Link>
              </li>
            </ul>

            <div className="flex shrink-0 items-center gap-0.5">
              <div data-pp-morph-item className="hidden lg:block">
                <IconButton label="Search products" onClick={() => setSearchOpen(true)}>
                  <Search className="h-[18px] w-[18px]" />
                </IconButton>
              </div>
              <Link
                data-pp-morph-item
                to="/checkout"
                aria-label={`Checkout, ${count} items`}
                className="type-button relative mr-1 inline-flex h-10 w-10 items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground lg:ml-1 lg:w-auto lg:px-4 transition-colors duration-[var(--duration-fast)] hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <ShoppingCart className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden lg:inline">Checkout</span>
                {count > 0 && (
                  <span className="absolute -right-1 -top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-pepper px-1 text-[10px] font-semibold tabular-nums text-pepper-foreground lg:static lg:h-5 lg:min-w-5 lg:bg-primary-foreground lg:px-1.5 lg:text-[11px] lg:text-primary">
                    {count}
                  </span>
                )}
              </Link>
              <Link
                data-pp-morph-item
                to={user ? (staff ? "/admin" : "/account") : "/auth/sign-in"}
                aria-label={user ? (staff ? "Admin" : "My account") : "Sign in"}
                title={user ? (staff ? "Admin" : "My account") : "Sign in"}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-foreground transition-colors hover:bg-container"
              >
                <User className="h-[18px] w-[18px]" />
              </Link>
              <div data-pp-morph-item className="hidden lg:block">
                <ThemeToggle />
              </div>
              <button
                id="pp-use-floating-dock"
                type="button"
                data-pp-dock-toggle
                data-pp-morph-item
                onClick={(event) => {
                  // Keyboard activation carries focus across to the dock's menu button.
                  const byKeyboard = event.detail === 0;
                  void switchNav("dock").then(() => {
                    if (byKeyboard) requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('[aria-controls="pp-dock-items"]')?.focus({ preventScroll: true }));
                  });
                }}
                aria-label="Use dock"
                title="Use dock"
                className="group relative ml-1 hidden h-10 w-10 items-center justify-center rounded-full text-foreground ring-1 ring-border transition-colors duration-[var(--duration-fast)] hover:bg-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:inline-flex"
              >
                <ChevronDown className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
                <span
                  aria-hidden="true"
                  className="type-small pointer-events-none absolute left-1/2 top-full mt-2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-full bg-foreground px-3 py-1.5 font-medium text-background opacity-0 shadow-soft transition-[opacity,transform] duration-200 ease-[var(--ease-settle)] group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 motion-reduce:transition-none motion-reduce:delay-0"
                >
                  Use dock
                </span>
              </button>
              <button
                type="button"
                ref={menuButtonRef}
                onClick={() => setMenuOpen((v) => !v)}
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                aria-expanded={menuOpen}
                aria-controls="pp-mobile-dock"
                className={cn("pp-burger relative ml-0.5 inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-300 lg:hidden", menuOpen ? "bg-primary text-primary-foreground" : "bg-container text-foreground")}
              >
                <span aria-hidden="true" />
                <span aria-hidden="true" />
                <span aria-hidden="true" />
              </button>
            </div>
          </nav>
        </div>
      </header>

      <MobileDock open={menuOpen} onClose={closeMenu} triggerRef={menuButtonRef} count={count} onSearch={() => setSearchOpen(true)} onCart={openCart} />

      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  );
}