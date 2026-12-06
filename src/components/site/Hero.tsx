import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { HERO_BREAKPOINTS, HERO_SLIDES } from "@/assets/hero/carousel";
import "./hero-carousel.css";

const INTERVAL_MS = 6500;
const NEXT_SECTION_ID = "discover-range";
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Full-width banner carousel. Each slide ships one picture per screen band (340, 640, 720,
 * 1024, 1280, 1530+) that was recomposed for that shape, so the words printed on the banners
 * are never cropped. Nothing is written over the art except the counter + arrows (bottom
 * right) and a label-less scroll cue (bottom centre).
 */
export function Hero() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hovered, setHovered] = useState(false);
  const touchX = useRef<number | null>(null);
  const count = HERO_SLIDES.length;

  // Decided after mount: the server cannot read the visitor's motion setting.
  useEffect(() => {
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    if (!playing || hovered) {
      return;
    }
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % count), INTERVAL_MS);
    return () => window.clearTimeout(id);
  }, [playing, hovered, index, count]);

  const go = useCallback(
    (next: number) => {
      setPlaying(false);
      setIndex(((next % count) + count) % count);
    },
    [count],
  );

  const scrollNext = useCallback((e: React.MouseEvent<HTMLAnchorElement>) => {
    const target = document.getElementById(NEXT_SECTION_ID);
    if (!target) {
      return;
    }
    e.preventDefault();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // scroll-margin-top on the target keeps the fixed header off the section start.
    target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    target.focus({ preventScroll: true });
  }, []);

  return (
    <section
      aria-roledescription="carousel"
      aria-labelledby="hero-headline"
      className="pp-hero-carousel"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") {
          go(index - 1);
        }
        if (e.key === "ArrowRight") {
          go(index + 1);
        }
      }}
      onTouchStart={(e) => {
        touchX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const start = touchX.current;
        const end = e.changedTouches[0]?.clientX;
        touchX.current = null;
        if (start === null || end === undefined || Math.abs(end - start) < 40) {
          return;
        }
        go(end < start ? index + 1 : index - 1);
      }}
    >
      <h1 id="hero-headline" className="sr-only">
        Plants &amp; Pure — Healthy Living on the Go.
      </h1>

      <div className="pp-hero-carousel-frame">
        {HERO_SLIDES.map((slide, i) => {
          const active = i === index;
          return (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              aria-hidden={!active}
              className={cn("pp-hero-slide", active && "is-active")}
            >
              <picture>
                {/* Phones held sideways are wider than 640 but short: they get the 4:3 art. */}
                <source media="(max-width: 719px) and (orientation: landscape)" srcSet={slide.src[720]} />
                {/* Short, wide-ish phones (360x640, 375x667): the 0.72 portrait art crops far less than the 1:2 art. */}
                <source media="(max-width: 719px) and (min-aspect-ratio: 27/50)" srcSet={slide.src[640]} />
                {HERO_BREAKPOINTS.map((w) => (
                  <source key={w} media={`(min-width: ${w}px)`} srcSet={slide.src[w]} />
                ))}
                {/* Below 340px (and any browser without <picture>) the smallest portrait art is used. */}
                <img
                  src={slide.src[340]}
                  alt={slide.alt}
                  loading={i === 0 ? "eager" : "lazy"}
                  fetchPriority={i === 0 ? "high" : "auto"}
                  decoding="async"
                  draggable={false}
                />
              </picture>
            </div>
          );
        })}

        <div className="pp-hero-controls" role="group" aria-label="Slide controls">
          <button type="button" className="pp-hero-btn" aria-label="Previous slide" onClick={() => go(index - 1)}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="pp-hero-count" aria-live="polite" aria-atomic="true">
            <span className="sr-only">Slide </span>
            {pad(index + 1)} / {pad(count)}
          </span>
          <button type="button" className="pp-hero-btn" aria-label="Next slide" onClick={() => go(index + 1)}>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <a href={`#${NEXT_SECTION_ID}`} className="pp-hero-scroll" aria-label="Scroll to the next section" onClick={scrollNext}>
          <ChevronDown className="h-5 w-5" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
