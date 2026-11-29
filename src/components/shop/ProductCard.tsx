import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ShoppingCart } from "lucide-react";
import { cldUrl } from "@/lib/catalogue";
import { companyPhotoFor } from "@/assets/company";
import { useCart } from "@/lib/cart-store";
import { CURRENCY_SYMBOL, formatAmount, formatGHS } from "@/lib/money";
import type { Product } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * `GH₵  ~~60.00~~  45.00` — the symbol is written once, the old price is struck through,
 * and the new price sits beside it. Assistive tech hears the plain sentence instead.
 */
export function Price({ price, compareAt, className }: { price: number; compareAt?: number | null; className?: string }) {
  const onSale = typeof compareAt === "number" && compareAt > price;
  return (
    <span className={cn("inline-flex items-baseline gap-1.5 tabular-nums", className)}>
      <span className="sr-only">Price {formatGHS(price)}{onSale ? `, was ${formatGHS(compareAt!)}` : ""}</span>
      <span aria-hidden className="inline-flex items-baseline gap-1.5">
        <span>{CURRENCY_SYMBOL}</span>
        {onSale && <s className="text-[0.85em] font-normal text-muted-foreground">{formatAmount(compareAt!)}</s>}
        <span>{formatAmount(price)}</span>
      </span>
    </span>
  );
}

export function ProductImage({ src, alt, className, w = 700, priority = false, square = false, fit = false }: { src: string | null | undefined; alt: string; className?: string; w?: number; priority?: boolean; square?: boolean; fit?: boolean }) {
  const [broken, setBroken] = useState(false);
  const url = !broken ? (fit ? cldUrl(src, w, { crop: "fit" }) : cldUrl(src, w, { h: square ? w : Math.round(w * 1.25) })) : null;
  if (url) {
    return <img src={url} alt={alt} loading={priority ? "eager" : "lazy"} decoding="async" onError={() => setBroken(true)} className={cn("h-full w-full object-cover", className)} />;
  }
  // No database image yet: use the company's own studio photo for this product when we have one.
  const own = companyPhotoFor(alt);
  if (own) {
    return <img src={own} alt={alt} loading={priority ? "eager" : "lazy"} decoding="async" className={cn("h-full w-full bg-night object-cover", className)} />;
  }
  return <img src="/product-placeholder.svg" alt="" className={cn("h-full w-full object-cover", className)} />;
}

export function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  const add = useCart((s) => s.add);
  const soldOut = product.stock <= 0;
  const lowStock = !soldOut && product.stock <= 5;
  const image = product.images[0];
  return (
    <article className="group relative flex h-full flex-col focus-within:outline-none">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[1.75rem] bg-container ring-1 ring-inset ring-border/60 transition-[box-shadow,border-radius] duration-700 ease-[var(--ease-settle)] group-hover:rounded-[2.25rem] group-hover:shadow-lift group-focus-within:ring-2 group-focus-within:ring-ring">
        <span aria-hidden="true" className="pp-card-halo z-10 mix-blend-multiply dark:mix-blend-screen" />
        <ProductImage src={image?.url} alt={image?.alt || product.title} priority={priority} w={640} className={cn("mix-blend-multiply transition-transform duration-[1100ms] dark:mix-blend-normal ease-[var(--ease-settle)] group-hover:scale-[1.07]", soldOut && "opacity-60 grayscale-[30%]")} />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-foreground/25 to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" aria-hidden="true" />
        <div className="absolute left-3 top-3 z-20 flex flex-col items-start gap-1.5">
          {soldOut && <span className="type-label rounded-full bg-surface/95 px-2.5 py-1 text-foreground shadow-soft backdrop-blur">Sold out</span>}
          {lowStock && <span className="type-label rounded-full bg-surface/95 px-2.5 py-1 text-pepper shadow-soft backdrop-blur">Only {product.stock} left</span>}
        </div>
        {product.weight_grams ? (
          <span className="absolute right-3 top-3 z-20 rounded-full bg-surface/90 px-2.5 py-1 text-[0.6875rem] font-semibold tabular-nums text-foreground/80 backdrop-blur">{product.weight_grams} g</span>
        ) : null}
        <button
          type="button"
          disabled={soldOut}
          onClick={() => add(product, 1)}
          aria-label={soldOut ? `${product.title} is sold out` : `Add ${product.title} to cart`}
          className="absolute bottom-3 right-3 z-20 inline-flex h-11 items-center justify-center gap-0 overflow-hidden rounded-full bg-pepper px-3 text-pepper-foreground shadow-lift transition-[gap,padding,transform,background-color] duration-500 ease-[var(--ease-settle)] hover:bg-pepper-hover active:scale-95 disabled:bg-surface disabled:text-muted-foreground sm:group-hover:gap-2 sm:group-hover:px-4"
        >
          <ShoppingCart className="h-4 w-4 shrink-0" />
          <span aria-hidden="true" className="type-button max-w-0 overflow-hidden whitespace-nowrap transition-[max-width] duration-500 ease-[var(--ease-settle)] sm:group-hover:max-w-[4rem]">{soldOut ? "" : "Add"}</span>
          <span className="sr-only">{soldOut ? "Sold out" : "Add to cart"}</span>
        </button>
      </div>
      <div className="flex flex-1 flex-col px-1 pt-4">
        {product.category && <p className="type-label truncate text-muted-foreground">{product.category.name}</p>}
        <h3 className="mt-1 font-display text-[1.2rem] leading-snug text-heading sm:text-[1.35rem]">
          {/* Stretched link: the whole card opens the product page (description, price, details). */}
          <Link to="/product/$slug" params={{ slug: product.slug }} title={product.title} className="line-clamp-2 transition-colors after:absolute after:inset-0 after:z-0 after:content-[''] hover:text-pepper focus-visible:outline-none">
            {product.title}
          </Link>
        </h3>
        {product.tagline && <p className="type-small mt-1 line-clamp-1 text-muted-foreground">{product.tagline}</p>}
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <Price price={product.price} compareAt={product.compare_at_price} className="type-body font-semibold" />
          <span aria-hidden="true" className="h-px flex-1 origin-left scale-x-50 bg-border transition-transform duration-700 ease-[var(--ease-settle)] group-hover:scale-x-100" />
        </div>
      </div>
    </article>
  );
}
