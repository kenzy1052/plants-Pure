import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, ArrowUpRight, Pause, Play } from "lucide-react";
import { discoveryItems, discoveryPaused } from "@/lib/discovery";
import type { Product } from "@/lib/types";
import { cn } from "@/lib/utils";
import "./signature.css";

const DWELL = 4200;

/** Signed shortest distance from the active slide on a ring of n items. */
function ringOffset(i: number, active: number, n: number) {
  let d = (i - active) % n;
  if (d > n / 2) d -= n;
  if (d < -n / 2) d += n;
  return d;
}

/**
 * The product carousel: tall arched cards on one endless row, with the centre card in focus.
 * Drag, swipe, arrow keys or the round buttons move it; it also moves on its own while nothing asks
 * it to stop (hover, focus, touch, manual pause, reduced motion, offscreen, hidden tab).
 */
export function ProductDiscovery({ products, catalogueUnavailable = false }: { products: Product[]; catalogueUnavailable?: boolean }) {
  const items = useMemo(() => discoveryItems(products), [products]);
  const n = items.length;
  const section = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [manual, setManual] = useState(false);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [touching, setTouching] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [visible, setVisible] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [drag, setDrag] = useState(0);
  const dragStart = useRef<{ x: number; y: number; step: number; moved: boolean } | null>(null);
  const paused = discoveryPaused({ manual, hover, focus, touching, open: false, reduced, visible, hidden });

  const go = useCallback((next: number) => setActive(((next % n) + n) % n), [n]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReduced(media.matches);
    const updateVisibility = () => setHidden(document.hidden);
    updateMotion();
    updateVisibility();
    media.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateVisibility);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting ?? false), { threshold: 0.2 });
    if (section.current) observer.observe(section.current);
    return () => {
      media.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateVisibility);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (paused) return;
    const t = window.setTimeout(() => go(active + 1), DWELL);
    return () => window.clearTimeout(t);
  }, [active, paused, go]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const step = e.currentTarget.querySelector<HTMLElement>(".pp-card")?.offsetWidth || 280;
    dragStart.current = { x: e.clientX, y: e.clientY, step, moved: false };
    setTouching(true);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = dragStart.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    if (!s.moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - s.y)) {
      s.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (s.moved) setDrag(Math.max(-3, Math.min(3, -dx / s.step)));
  };
  const endDrag = () => {
    const s = dragStart.current;
    dragStart.current = null;
    setTouching(false);
    if (s?.moved) {
      const steps = Math.round(drag) || (Math.abs(drag) > 0.18 ? Math.sign(drag) : 0);
      go(active + steps);
    }
    setDrag(0);
  };

  const current = items[active]!;
  const controlClass =
    "inline-flex items-center justify-center rounded-full border border-border bg-surface text-foreground shadow-soft transition-[background-color,color,transform] duration-300 ease-[var(--ease-settle)] hover:-translate-y-0.5 hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <section
      ref={section}
      aria-labelledby="discovery-heading"
      aria-roledescription="carousel"
      className="pp-shelf overflow-hidden py-16 sm:py-24"
      data-tone={current.tone}
      data-paused={paused}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") setHover(true); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") setHover(false); }}
      onFocus={(e) => { if (e.target.matches(":focus-visible")) setFocus(true); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false); }}
    >
      <div className="container-page flex flex-col items-center text-center">
        <p className="type-label flex items-center gap-3 text-pepper">
          <span aria-hidden="true" className="h-px w-8 bg-pepper" /> The Plants &amp; Pure range
          <span aria-hidden="true" className="h-px w-8 bg-pepper" />
        </p>
        <h2 id="discovery-heading" className="type-section mt-3 text-heading">
          Discover our <em className="text-pepper">range</em>
        </h2>
        <p className="type-body mt-4 max-w-xl text-muted-foreground">
          From everyday cooking essentials to natural oils and herbs, discover quality products thoughtfully brought together by Plants &amp; Pure.
        </p>
      </div>

      <div
        className="pp-shelf-stage mt-8 sm:mt-12"
        role="group"
        aria-label={`Products, ${current.name} shown`}
        tabIndex={0}
        data-dragging={drag !== 0}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") { e.preventDefault(); go(active + 1); }
          if (e.key === "ArrowLeft") { e.preventDefault(); go(active - 1); }
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {items.map((item, i) => {
          const d = ringOffset(i, active, n) - drag;
          const isActive = i === active;
          const category = item.product?.category?.name ?? item.packCategory;
          const description = item.product?.tagline?.trim() || null;
          return (
            <article
              key={item.key}
              aria-hidden={!isActive}
              className="pp-card"
              data-tone={item.tone}
              data-active={isActive}
              data-far={Math.abs(d) > 3.5}
              style={{ "--x": d, "--ad": Math.abs(d), zIndex: 100 - Math.round(Math.abs(d) * 10) } as CSSProperties}
            >
              <div className="pp-card-art">
                <img src={item.cutout} alt="" width={400} height={800} loading={Math.abs(d) <= 2 ? "eager" : "lazy"} decoding="async" draggable={false} />
              </div>
              <div className="pp-card-body">
                <p className="pp-card-kicker">
                  {category} <span aria-hidden="true">·</span> {item.packWeight}
                </p>
                <h3 className="pp-card-name">{item.name}</h3>
                <p className="pp-card-copy">{description}</p>
                {item.product ? (
                  <Link to="/product/$slug" params={{ slug: item.product.slug }} className="pp-card-action" tabIndex={isActive ? 0 : -1} draggable={false}>
                    <span>View product</span>
                    <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                ) : (
                  <Link to="/shop" search={{ q: item.search }} className="pp-card-action" tabIndex={isActive ? 0 : -1} draggable={false}>
                    <span>Find in the shop</span>
                    <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                )}
              </div>
              {/* A side card is one big target that brings itself to the centre. */}
              {!isActive && (
                <button type="button" tabIndex={-1} aria-label={`Show ${item.name}`} className="absolute inset-0 z-10 cursor-pointer rounded-[inherit]" onClick={() => go(i)} />
              )}
            </article>
          );
        })}
      </div>

      <div className="mt-8 flex items-center justify-center gap-4">
        <button type="button" onClick={() => go(active - 1)} aria-label="Previous product" className={cn(controlClass, "h-14 w-14")}>
          <ArrowLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          disabled={reduced}
          onClick={() => setManual((v) => !v)}
          aria-pressed={manual || reduced}
          aria-label={reduced ? "Automatic movement disabled" : manual ? "Resume automatic movement" : "Pause automatic movement"}
          title={reduced ? "Automatic movement disabled" : manual ? "Resume automatic movement" : "Pause automatic movement"}
          className={cn(controlClass, "h-11 w-11 disabled:opacity-50")}
        >
          {manual || reduced ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
        </button>
        <button type="button" onClick={() => go(active + 1)} aria-label="Next product" className={cn(controlClass, "h-14 w-14")}>
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
      <p className="sr-only" aria-live={paused ? "polite" : "off"}>{current.name}</p>
      {catalogueUnavailable && <p className="type-small mt-5 text-center text-muted-foreground">Product details are unavailable right now.</p>}
    </section>
  );
}
