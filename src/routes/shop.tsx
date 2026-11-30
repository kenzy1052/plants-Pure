import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Loader2, Search, X } from "lucide-react";
import { ProductCard } from "@/components/shop/ProductCard";
import { Reveal } from "@/components/site/Reveal";
import "@/components/site/signature.css";
import { Button } from "@/components/ui/button";
import { categoriesQuery, PAGE_SIZE, productsQuery, sanitizeSearch, SORTS, type Sort } from "@/lib/catalogue";
import { cn } from "@/lib/utils";

const searchSchema = z.object({
  q: z.string().max(80).optional().catch(undefined),
  category: z.string().max(80).regex(/^[a-z0-9-]*$/).optional().catch(undefined),
  sort: z.enum(["featured", "newest", "price-asc", "price-desc"]).optional().catch(undefined),
  page: z.number().int().min(1).max(500).optional().catch(undefined),
});

export const Route = createFileRoute("/shop")({
  validateSearch: (s) => searchSchema.parse(s),
  head: () => ({
    meta: [
      { title: "Shop natural spices, herbs & oils | Plants & Pure Ghana" },
      { name: "description", content: "Browse Plants & Pure's quality spices, herbs and oils. Prices in Ghana cedis, delivered or collected in Accra." },
      { property: "og:title", content: "Shop — Plants & Pure" },
      { property: "og:description", content: "Natural spices, herbs and oils from Accra, Ghana." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://www.plantsandpure.com/shop" }],
  }),
  component: Shop,
});

function Shop() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/shop" });
  const [term, setTerm] = useState(search.q ?? "");
  const sort: Sort = search.sort ?? "featured";
  const page = search.page ?? 1;

  useEffect(() => setTerm(search.q ?? ""), [search.q]);
  useEffect(() => {
    const t = setTimeout(() => {
      const clean = sanitizeSearch(term);
      if (clean !== (search.q ?? "")) navigate({ search: (s) => ({ ...s, q: clean || undefined, page: undefined }), replace: true });
    }, 350);
    return () => clearTimeout(t);
  }, [term]); // eslint-disable-line react-hooks/exhaustive-deps

  const categories = useQuery(categoriesQuery());
  const products = useQuery({ ...productsQuery({ q: search.q, category: search.category, sort, page }), placeholderData: (prev) => prev });
  const activeCategory = categories.data?.find((c) => c.slug === search.category);

  const total = products.data?.total;

  return (
    <div className="pb-10">
      {/* Masthead */}
      <section className="relative overflow-hidden pt-[7.5rem] sm:pt-36">
        <div aria-hidden="true" className="pp-outline-title pointer-events-none absolute -right-6 top-20 select-none whitespace-nowrap text-[clamp(7rem,4rem+16vw,18rem)] font-semibold sm:top-16">
          Pantry
        </div>
        <div className="container-page relative">
          <Reveal>
            <p className="type-label flex items-center gap-3 text-pepper">
              <span aria-hidden="true" className="h-px w-8 bg-pepper" /> Shop
            </p>
            <h1 className="mt-4 font-display text-[clamp(2.75rem,1.6rem+5vw,5.5rem)] font-medium leading-[0.95] tracking-[-0.03em] text-heading">
              {activeCategory ? activeCategory.name : <>The full <em className="text-pepper">range</em></>}
              {typeof total === "number" && <sup className="ml-2 align-super font-sans text-[0.28em] font-semibold tracking-normal text-muted-foreground">({total})</sup>}
            </h1>
            <p className="type-lead mt-5 max-w-xl text-muted-foreground">
              {search.q ? `Results for “${search.q}”` : "Quality spices, herbs and oils. Pay securely in GH₵ and choose delivery or collection in Accra."}
            </p>
          </Reveal>

          {/* Category tabs */}
          <nav aria-label="Categories" className="pp-rail -mx-[var(--spacing-gutter)] mt-10 flex gap-7 overflow-x-auto border-b border-border px-[var(--spacing-gutter)] sm:gap-10">
            <Link
              to="/shop"
              search={(s) => ({ ...s, category: undefined, page: undefined })}
              aria-current={!search.category ? "page" : undefined}
              className={cn("relative shrink-0 pb-4 font-display text-xl transition-colors sm:text-2xl", !search.category ? "text-heading" : "text-muted-foreground hover:text-foreground")}
            >
              All
              <span aria-hidden="true" className={cn("absolute inset-x-0 -bottom-px h-0.5 origin-left bg-pepper transition-transform duration-500 ease-[var(--ease-settle)]", !search.category ? "scale-x-100" : "scale-x-0")} />
            </Link>
            {categories.data?.map((c) => {
              const on = search.category === c.slug;
              return (
                <Link
                  key={c.id}
                  to="/shop"
                  search={(s) => ({ ...s, category: c.slug, page: undefined })}
                  aria-current={on ? "page" : undefined}
                  className={cn("relative shrink-0 pb-4 font-display text-xl transition-colors sm:text-2xl", on ? "text-heading" : "text-muted-foreground hover:text-foreground")}
                >
                  {c.name}
                  <sup className="ml-1 font-sans text-[0.55em] font-semibold">{c.productCount}</sup>
                  <span aria-hidden="true" className={cn("absolute inset-x-0 -bottom-px h-0.5 origin-left bg-pepper transition-transform duration-500 ease-[var(--ease-settle)]", on ? "scale-x-100" : "scale-x-0")} />
                </Link>
              );
            })}
          </nav>
        </div>
      </section>

      {/* Toolbar */}
      <section className="container-page sticky top-[5rem] z-30 mt-5 sm:top-[5.25rem] lg:transition-[top,padding] lg:duration-700 lg:ease-[var(--ease-settle)] motion-reduce:transition-none lg:navdock:top-4 lg:navdock:pr-24">
        <div className="flex items-center gap-2 rounded-full border border-border bg-background/80 p-1.5 shadow-soft backdrop-blur-xl">
          <label className="relative flex min-w-0 flex-1 items-center">
            <Search className="pointer-events-none absolute left-4 h-4 w-4 text-muted-foreground" />
            <input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Search spices, herbs, oils…"
              aria-label="Search products"
              className="type-small h-11 w-full rounded-full bg-container pl-10 pr-9 outline-none focus:ring-2 focus:ring-ring"
            />
            {term && (
              <button type="button" onClick={() => setTerm("")} aria-label="Clear search" className="absolute right-3 rounded-full p-1 text-muted-foreground hover:text-foreground">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>
          <span className="hidden items-center gap-2 px-2 text-muted-foreground sm:flex">
            {products.isFetching && <Loader2 className="h-4 w-4 animate-spin" />}
            {products.data && <span className="type-label whitespace-nowrap">{products.data.total} product{products.data.total === 1 ? "" : "s"}</span>}
          </span>
          <select
            value={sort}
            onChange={(e) => navigate({ search: (s) => ({ ...s, sort: e.target.value === "featured" ? undefined : (e.target.value as Sort), page: undefined }) })}
            aria-label="Sort products"
            className="type-small h-11 max-w-[9.5rem] shrink-0 rounded-full bg-container px-4 outline-none focus:ring-2 focus:ring-ring sm:max-w-none"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="container-page pb-24 pt-10">
        {products.isPending ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i}>
                <div className="aspect-[4/5] animate-pulse rounded-[1.75rem] bg-container" />
                <div className="mt-4 h-3 w-1/3 animate-pulse rounded-full bg-container" />
                <div className="mt-2 h-5 w-2/3 animate-pulse rounded-full bg-container" />
              </div>
            ))}
          </div>
        ) : products.isError ? (
          <div className="rounded-[2rem] bg-container p-12 text-center">
            <p className="type-body text-muted-foreground">We couldn't load products right now.</p>
            <Button className="mt-5" onClick={() => products.refetch()}>
              Try again
            </Button>
          </div>
        ) : products.data.items.length === 0 ? (
          <div className="rounded-[2.5rem] bg-sage p-12 text-center sm:p-16">
            <h2 className="type-sub text-forest">{search.q ? "No products match your search" : activeCategory ? `No ${activeCategory.name.toLowerCase()} in store yet` : "New products are on their way"}</h2>
            <p className="type-body mx-auto mt-3 max-w-md text-forest/75">
              {search.q ? "Try a different word, or browse all products." : "Our shelves are being stocked. Check back soon, or get in touch to order directly."}
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Button asChild>
                <Link to="/shop">See all products</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/contact">Contact us</Link>
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 sm:gap-y-14 md:grid-cols-3 xl:grid-cols-4">
              {products.data.items.map((p, i) => (
                <Reveal key={p.id} delay={(i % 4) * 90}>
                  <ProductCard product={p} priority={i < 4} />
                </Reveal>
              ))}
            </div>
            {products.data.pages > 1 && (
              <nav aria-label="Pagination" className="mt-16 flex items-center justify-center gap-2">
                {Array.from({ length: products.data.pages }).map((_, i) => (
                  <Link
                    key={i}
                    to="/shop"
                    search={(s) => ({ ...s, page: i === 0 ? undefined : i + 1 })}
                    aria-current={page === i + 1 ? "page" : undefined}
                    className={cn("type-small inline-flex h-11 w-11 items-center justify-center rounded-full", page === i + 1 ? "bg-foreground text-background" : "hover:bg-container")}
                  >
                    {i + 1}
                  </Link>
                ))}
              </nav>
            )}
            <p className="sr-only">Showing up to {PAGE_SIZE} products per page.</p>
          </>
        )}
      </section>
    </div>
  );
}
