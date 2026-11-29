import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { BUSINESS } from "@/lib/business";
import { PHOTO } from "@/assets/company";
import { Button } from "@/components/ui/button";

export function CompanyStory({ full = false }: { full?: boolean }) {
  return (
    <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-16">
      <figure className="lg:col-span-6">
        <img src={PHOTO.flatlayPouches} alt="Plants & Pure rosemary, garlic and cinnamon spice pouches with whole spices" width={1080} height={720} loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-sm object-cover" />
        <figcaption className="type-small mt-4 flex flex-wrap justify-between gap-2 text-muted-foreground">
          <span>Spices at the heart of our story.</span>
          <span>Plants &amp; Pure</span>
        </figcaption>
      </figure>
      <div className="lg:col-span-6">
        <p className="type-label text-brand">Since {BUSINESS.foundedLabel}</p>
        <h2 className="type-section mt-4 text-heading">From a home kitchen<br className="hidden sm:block" /> to your table.</h2>
        <div className="mt-6 space-y-5">
          <p className="type-body text-foreground">{full ? BUSINESS.story.paragraphs[0] : BUSINESS.story.origin}</p>
          <p className="type-body text-muted-foreground">{BUSINESS.story.paragraphs[1]}</p>
          {full && <p className="type-body text-muted-foreground">{BUSINESS.story.paragraphs[2]}</p>}
        </div>
        <dl className="mt-8 grid grid-cols-2 gap-6 border-t border-border pt-6">
          <div><dt className="type-label text-muted-foreground">Founded</dt><dd className="type-small mt-2 font-semibold">{BUSINESS.foundedLabel}</dd></div>
          <div><dt className="type-label text-muted-foreground">Our founder</dt><dd className="type-small mt-2 font-semibold">{BUSINESS.founder}</dd></div>
        </dl>
        {!full && <Button asChild variant="text" className="mt-7"><Link to="/about">Read our story <ArrowRight /></Link></Button>}
      </div>
    </div>
  );
}
