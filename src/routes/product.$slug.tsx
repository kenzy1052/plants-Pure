import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, ShieldCheck, ShoppingBag, Truck } from "lucide-react";
import { ProductCard, Price } from "@/components/shop/ProductCard";
import { ProductGallery } from "@/components/shop/ProductGallery";
import { StickyBuyBar } from "@/components/shop/StickyBuyBar";
import { Reveal } from "@/components/site/Reveal";
import { Button } from "@/components/ui/button";
import { cldUrl, fetchRelated, productQuery } from "@/lib/catalogue";
import { useCart } from "@/lib/cart-store";
import { formatGHS } from "@/lib/money";
import { usePageTitle } from "@/lib/page-title";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/product/$slug")({
  loader: async ({ context, params }) => {
    const product = await context.queryClient.ensureQueryData(productQuery(params.slug));
    if (!product) throw notFound();
    return { product };
  },
  head: ({ loaderData, params }) => {
    const p = loaderData?.product;
    if (!p) return { meta: [
      { title: "Product not found | Plants & Pure" },
      { name: "description", content: "This Plants & Pure product is not available." },
      { property: "og:title", content: "Product unavailable — Plants & Pure" },
      { property: "og:description", content: "This Plants & Pure product is not available." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ] };
    const desc = (p.tagline || p.description || `${p.title} from Plants & Pure, Accra.`).slice(0, 155);
    const image = cldUrl(p.images[0]?.url, 1200, { h: 630 });
    const url = `https://www.plantsandpure.com/product/${params.slug}`;
    return {
      meta: [
        { title: `${p.title} | Plants & Pure Ghana` },
        { name: "description", content: desc },
        { property: "og:title", content: `${p.title} — Plants & Pure` },
        { property: "og:description", content: desc },
        { property: "og:type", content: "product" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(image ? [{ property: "og:image", content: image }, { name: "twitter:image", content: image }] : []),
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Product",
            name: p.title,
            description: p.description || p.tagline || undefined,
            image: p.images.map((i) => i.url),
            category: p.category?.name,
            brand: { "@type": "Brand", name: "Plants & Pure" },
            offers: {
              "@type": "Offer",
              price: p.price.toFixed(2),
              priceCurrency: "GHS",
              availability: p.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
              url,
            },
          }),
        },
      ],
    };
  },
  notFoundComponent: () => (
    <div className="container-page flex min-h-[70vh] flex-col items-center justify-center pt-28 text-center">
      <h1 className="type-section">We couldn't find that product</h1>
      <p className="type-body mt-3 text-muted-foreground">It may have been removed or is no longer available.</p>
      <Button asChild className="mt-6">
        <Link to="/shop">Back to the shop</Link>
      </Button>
    </div>
  ),
  component: ProductPage,
});

function ProductPage() {
  const { slug } = Route.useParams();
  const { data: product } = useSuspenseQuery(productQuery(slug));
  const p = product!;
  const [qty, setQty] = useState(1);
  const add = useCart((s) => s.add);
  const setBarTitle = usePageTitle((s) => s.set);
  const related = useQuery({ queryKey: ["related", p.id], queryFn: () => fetchRelated(p), staleTime: 60_000 });
  const soldOut = p.stock <= 0;
  const lowStock = !soldOut && p.stock <= 5;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);

  // New product → start again from one unit.
  useEffect(() => setQty(1), [p.id]);

  // Once the big heading scrolls under the header, the product name moves into the header and stays there.
  useEffect(() => {
    const el = titleRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([e]) => {
        const gone = !!e && !e.isIntersecting && e.boundingClientRect.top < 96;
        setBarTitle(gone ? { title: p.title, subtitle: formatGHS(p.price) } : null);
      },
      { rootMargin: "-80px 0px 0px 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      setBarTitle(null);
    };
  }, [p.title, p.price, setBarTitle]);

  // Phones/tablets: the photo eases back (dims and shrinks a little) as the details card slides over it.
  useEffect(() => {
    const el = galleryRef.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      el.style.setProperty("--p", Math.min(1, Math.max(0, window.scrollY / (el.offsetHeight || 1))).toFixed(3));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [p.id]);

  const crumbs = (
    <nav aria-label="Breadcrumb" className="type-small flex items-center gap-1.5 text-muted-foreground">
      <Link to="/shop" className="link-line hover:text-foreground">Shop</Link>
      {p.category && (
        <>
          <ChevronRight className="h-3.5 w-3.5" />
          <Link to="/shop" search={{ category: p.category.slug }} className="link-line hover:text-foreground">{p.category.name}</Link>
        </>
      )}
      <ChevronRight className="h-3.5 w-3.5" />
      <span className="truncate text-foreground">{p.title}</span>
    </nav>
  );

  const max = Math.max(1, Math.min(p.stock, 100));
  const details = [
    p.description ? { title: "Description", body: p.description as React.ReactNode } : null,
    p.flavor_notes && p.flavor_notes.length > 0
      ? {
          title: "Flavour notes",
          body: (
            <div className="flex flex-wrap gap-2">
              {p.flavor_notes.map((n) => (
                <span key={n} className="type-small rounded-full bg-sage px-3 py-1 text-forest">{n}</span>
              ))}
            </div>
          ),
        }
      : null,
    p.culinary_uses ? { title: "How to use", body: p.culinary_uses as React.ReactNode } : null,
    p.ingredients ? { title: "Ingredients", body: p.ingredients as React.ReactNode } : null,
  ].filter(Boolean) as { title: string; body: React.ReactNode }[];

  return (
    <div className="pt-[4.5rem] lg:pt-28">
      <div className="container-page hidden lg:block">{crumbs}</div>

      <div className="lg:container-page lg:mt-6 lg:grid lg:grid-cols-12 lg:gap-12 xl:gap-16">
        {/* Gallery stage: stays put while the details scroll */}
        <div ref={galleryRef} className="sticky top-[4.5rem] z-0 lg:top-24 lg:col-span-7 lg:self-start">
          <div className="max-lg:[opacity:calc(1_-_var(--p,0)_*_0.45)] max-lg:[transform:scale(calc(1_-_var(--p,0)_*_0.06))] max-lg:origin-top">
            <ProductGallery images={p.images} title={p.title} hero />
          </div>
          <Link
            to="/shop"
            aria-label="Back to the shop"
            className="absolute left-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-background/90 shadow-soft backdrop-blur lg:hidden"
          >
            <ChevronLeft className="h-5 w-5" />
          </Link>
        </div>

        {/* Details */}
        <div className="relative z-10 -mt-8 rounded-t-[2.25rem] bg-surface px-5 pb-12 pt-3 shadow-[0_-18px_40px_-22px_rgb(0_0_0/0.4)] sm:px-8 lg:col-span-5 lg:mt-0 lg:transition-[padding] lg:duration-700 lg:ease-[var(--ease-settle)] motion-reduce:transition-none lg:navdock:pr-16 lg:rounded-none lg:bg-transparent lg:px-0 lg:pt-6 lg:shadow-none">
          <div aria-hidden className="mx-auto mb-5 h-1.5 w-12 rounded-full bg-border lg:hidden" />
          <div className="flex flex-wrap items-center gap-2">
            {p.category && (
              <Link to="/shop" search={{ category: p.category.slug }} className="type-label rounded-full border border-border px-3 py-1 text-muted-foreground transition-colors hover:border-foreground hover:text-foreground">
                {p.category.name}
              </Link>
            )}
            <span className={cn("type-label inline-flex items-center gap-1.5 rounded-full px-3 py-1", soldOut ? "bg-destructive/10 text-destructive" : lowStock ? "bg-pepper/10 text-pepper" : "bg-olive/10 text-olive")}>
              <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", soldOut ? "bg-destructive" : lowStock ? "bg-pepper animate-pulse" : "bg-olive")} />
              {soldOut ? "Currently sold out" : lowStock ? `Only ${p.stock} left in stock` : "In stock"}
            </span>
          </div>

          <h1 ref={titleRef} className="mt-5 scroll-mt-24 font-display text-[clamp(2.4rem,1.6rem+3.4vw,4.25rem)] font-medium leading-[0.98] tracking-[-0.03em] text-heading">{p.title}</h1>
          {p.tagline && <p className="type-lead mt-4 text-muted-foreground">{p.tagline}</p>}

          <div className="mt-7 flex items-end justify-between gap-4 border-y border-border py-5">
            <div>
              <p className="type-label text-muted-foreground">Price</p>
              <Price price={p.price} compareAt={p.compare_at_price} className="mt-1 font-display text-3xl text-heading" />
            </div>
            {p.weight_grams ? (
              <div className="text-right">
                <p className="type-label text-muted-foreground">Net weight</p>
                <p className="mt-1 font-display text-3xl tabular-nums text-heading">{p.weight_grams}<span className="ml-1 text-base text-muted-foreground">g</span></p>
              </div>
            ) : null}
          </div>

          {/* Desktop purchase (phones use the sticky bar) */}
          <div className="mt-6 hidden items-center gap-3 lg:flex">
            <div className="inline-flex h-14 shrink-0 items-center rounded-full border border-border bg-surface px-1">
              <button type="button" aria-label="Decrease quantity" disabled={soldOut || qty <= 1} onClick={() => setQty(Math.max(1, qty - 1))} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-container disabled:opacity-40">
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-8 text-center tabular-nums" aria-live="polite" aria-label={`Quantity ${qty}`}>{qty}</span>
              <button type="button" aria-label="Increase quantity" disabled={soldOut || qty >= max} onClick={() => setQty(Math.min(max, qty + 1))} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-container disabled:opacity-40">
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <Button variant="pepper" size="lg" className="group h-14 flex-1 rounded-full text-base" disabled={soldOut} onClick={() => add(p, qty)}>
              <ShoppingBag className="transition-transform duration-300 group-hover:-rotate-12" />
              {soldOut ? "Sold out" : `Add to cart · ${formatGHS(p.price * qty)}`}
            </Button>
          </div>

          <ul className="mt-6 grid grid-cols-2 gap-3">
            <li className="rounded-3xl bg-container p-4">
              <Truck className="h-5 w-5 text-olive" />
              <p className="type-small mt-3 font-semibold text-foreground">Delivery or collection</p>
              <p className="type-small mt-0.5 text-muted-foreground">In Accra — options shown at checkout</p>
            </li>
            <li className="rounded-3xl bg-container p-4">
              <ShieldCheck className="h-5 w-5 text-olive" />
              <p className="type-small mt-3 font-semibold text-foreground">Secure payment</p>
              <p className="type-small mt-0.5 text-muted-foreground">In GHS through Paystack</p>
            </li>
          </ul>

          {details.length > 0 && (
            <div className="mt-10 border-t border-border">
              {details.map((d, i) => (
                <Detail key={d.title} index={i + 1} title={d.title} open={i === 0}>{d.body}</Detail>
              ))}
            </div>
          )}
        </div>
      </div>

      {related.data && related.data.length > 0 && (
        <section className="relative z-10 bg-background section-space">
          <div className="container-page flex items-end justify-between gap-4">
            <Reveal>
              <p className="type-label text-pepper">Keep exploring</p>
              <h2 className="type-section mt-2">You may also <em className="text-pepper">like</em></h2>
            </Reveal>
            <Link to="/shop" className="type-button link-line hidden shrink-0 sm:inline-block">See the full range</Link>
          </div>
          <div className="pp-rail container-page mt-10 flex gap-4 overflow-x-auto pb-2 md:grid md:grid-cols-4 md:overflow-visible">
            {related.data.map((r, i) => (
              <Reveal key={r.id} delay={i * 80} className="w-[70%] shrink-0 sm:w-[42%] md:w-auto">
                <ProductCard product={r} />
              </Reveal>
            ))}
          </div>
        </section>
      )}
      <div className="h-24 lg:h-10" />

      <StickyBuyBar title={p.title} price={p.price} compareAt={p.compare_at_price} stock={p.stock} qty={qty} onQty={setQty} onAdd={() => add(p, qty)} />
    </div>
  );
}

function Detail({ title, children, index, open = false }: { title: string; children: React.ReactNode; index: number; open?: boolean }) {
  return (
    <details open={open} className="group border-b border-border py-5 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-center gap-4">
        <span className="font-display text-sm tabular-nums text-pepper">{String(index).padStart(2, "0")}</span>
        <span className="flex-1 font-display text-xl text-heading">{title}</span>
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border transition-[transform,background-color] duration-300 group-open:rotate-45 group-open:bg-primary group-open:text-primary-foreground">
          <Plus className="h-4 w-4" />
        </span>
      </summary>
      <div className="type-body mt-4 whitespace-pre-line pl-9 text-muted-foreground">{children}</div>
    </details>
  );
}
