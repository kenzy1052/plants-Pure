import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { BUSINESS } from "@/lib/business";
import { PHOTO } from "@/assets/company";
import { Reveal } from "@/components/site/Reveal";
import "./home-sections.css";

/** Replaces the old "Our product range" carousel: what we promise on every pack, in our own words. */
export function QualityPromise() {
  return (
    <section id="quality" aria-labelledby="quality-heading" className="container-page pt-20 sm:pt-28">
      <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-16">
        <Reveal variant="left" className="lg:col-span-5">
          <figure>
            <img src={PHOTO.flatlayChili} alt="Whole spices and Plants & Pure pouches laid out on a table" width={1080} height={720} loading="lazy" decoding="async" className="aspect-[4/5] w-full object-cover" />
            <figcaption className="type-small mt-3 text-muted-foreground">Prepared with care in Accra.</figcaption>
          </figure>
        </Reveal>
        <Reveal variant="right" className="lg:col-span-7">
          <p className="type-label text-brand">Our quality commitment</p>
          <h2 id="quality-heading" className="type-section mt-4 max-w-xl text-heading">What goes into every pack, you can trust.</h2>
          <p className="type-body mt-5 max-w-xl text-muted-foreground">
            Natural spices, herbs and oils, selected and packed with genuine care. This is how we keep our promise to you.
          </p>
          <ol className="mt-8 border-t border-border">
            {BUSINESS.commitments.map((c, i) => (
              <li key={c} className="flex gap-5 border-b border-border py-4">
                <span aria-hidden="true" className="type-small w-6 flex-none pt-0.5 font-semibold tabular-nums text-brand">{String(i + 1).padStart(2, "0")}</span>
                <span className="type-body text-foreground">{c}</span>
              </li>
            ))}
          </ol>
          <Link to="/about" className="pp-textlink mt-8">
            Read our story <ArrowRight className="h-4 w-4" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}
