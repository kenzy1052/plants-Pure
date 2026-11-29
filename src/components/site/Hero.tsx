import type { CSSProperties } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import hero320 from "@/assets/hero/hero-320.webp";
import hero380 from "@/assets/hero/hero-380.webp";
import hero640 from "@/assets/hero/hero-640.webp";
import hero740 from "@/assets/hero/hero-740.webp";
import hero1024 from "@/assets/hero/hero-1024.webp";
import heroLaptop from "@/assets/hero/hero-laptop.webp";
import heroLandscape from "@/assets/hero/hero-landscape.webp";
import "./signature.css";

const HERO_ALT =
  "A dark wooden table framed by fresh basil, a glass bottle of golden oil, a bowl of mixed peppercorns, rosemary, sea salt, bay leaves and a bowl of ground turmeric";

/**
 * One composition per screen shape, all made from the table picture the owner supplied. The first
 * matching source wins, so the order matters: sideways phones, wide laptops, landscape tablets, then portrait
 * widths from large to small. Phones under 380px use the <img> fallback.
 */
const SOURCES = [
  { media: "(max-height: 500px) and (orientation: landscape)", src: heroLandscape, width: 1672, height: 696 },
  { media: "(min-width: 1280px) and (min-aspect-ratio: 3/2)", src: heroLaptop, width: 1672, height: 941 },
  { media: "(min-width: 1024px) and (min-aspect-ratio: 17/10)", src: heroLaptop, width: 1672, height: 941 },
  { media: "(min-width: 640px) and (min-aspect-ratio: 1/1)", src: hero1024, width: 2048, height: 1536 },
  { media: "(min-width: 740px)", src: hero740, width: 1536, height: 1920 },
  { media: "(min-width: 640px)", src: hero640, width: 1280, height: 1716 },
  { media: "(min-width: 380px)", src: hero380, width: 1080, height: 2000 },
] as const;

/** Full-screen table hero with the company's words centred on the boards. Dark tokens keep them legible on wood. */
export function Hero() {
  return (
    <section aria-labelledby="hero-headline" className="pp-hero-stage pp-table-hero dark">
      <picture className="pp-table-hero-picture">
        {SOURCES.map((s) => (
          <source key={s.media} media={s.media} srcSet={s.src} width={s.width} height={s.height} />
        ))}
        <img
          src={hero320}
          alt={HERO_ALT}
          width={720}
          height={1333}
          loading="eager"
          decoding="async"
          fetchPriority="high"
          draggable={false}
        />
      </picture>
      <div aria-hidden="true" className="pp-table-hero-shade" />

      <div className="pp-table-hero-content">
        <p className="pp-fade-up type-label flex items-center gap-3 text-foreground/85" style={{ "--i": 0 } as CSSProperties}>
          <span aria-hidden="true" className="h-px w-8 bg-pepper sm:w-10" />
          Plants &amp; Pure Presents
          <span aria-hidden="true" className="h-px w-8 bg-pepper sm:w-10" />
        </p>

        <h1 id="hero-headline" className="pp-table-hero-title">
          <span className="pp-hero-word text-heading" style={{ "--i": 1 } as CSSProperties}>
            <span>Healthy Living</span>
          </span>{" "}
          <span className="pp-hero-word italic text-pepper" style={{ "--i": 2 } as CSSProperties}>
            <span>on the Go.</span>
          </span>
        </h1>

        <p className="pp-fade-up pp-table-hero-lead" style={{ "--i": 4 } as CSSProperties}>
          Plants &amp; Pure brings you quality natural spices, herbs and oils to make everyday
          living healthier, easier and more flavourful.
        </p>

        <div className="pp-fade-up flex flex-col items-center gap-4" style={{ "--i": 5 } as CSSProperties}>
          <Button asChild size="lg" className="group/btn h-14 rounded-full pl-7 pr-2.5 ring-1 ring-foreground/30">
            <a href="#discover-range">
              Explore Our Range
              <span className="ml-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary-foreground text-primary transition-transform duration-[var(--duration-standard)] ease-[var(--ease-settle)] group-hover/btn:rotate-[-45deg]">
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </span>
            </a>
          </Button>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-foreground/80">
            Spices · Herbs · Oils
          </p>
        </div>
      </div>
    </section>
  );
}
