import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, MapPin } from "lucide-react";
import { Hero } from "@/components/site/Hero";
import { StackedSections } from "@/components/site/StackedSections";
import { Reveal } from "@/components/site/Reveal";
import { Parallax } from "@/components/site/Parallax";
import { QualityPromise } from "@/components/site/QualityPromise";
import { VisionMissionValues } from "@/components/site/VisionMissionValues";
import { RecipesPreview } from "@/components/site/RecipesPreview";
import { ContactPreview } from "@/components/site/ContactPreview";
import { BrandValues } from "@/components/site/BrandValues";
import { CompanyStory } from "@/components/site/CompanyStory";
import { JourneyTimeline } from "@/components/site/JourneyTimeline";
import { Testimonials } from "@/components/site/Testimonials";
import { Button } from "@/components/ui/button";
import { BUSINESS, CONTACT } from "@/lib/business";
import { PHOTO } from "@/assets/company";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Plants & Pure — Quality spices, herbs and oils from Accra, Ghana" },
      { name: "description", content: "Quality spices, herbs and oils from Plants & Pure Limited, Accra — healthy living on the go. Shop online and pay securely in Ghana cedis." },
      { property: "og:title", content: "Plants & Pure — Quality spices, herbs and oils" },
      { property: "og:description", content: "Wholesome, natural spices, herbs and oils from Accra, Ghana — healthy living on the go." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://www.plantsandpure.com/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "Plants & Pure Limited",
          url: "https://www.plantsandpure.com",
          foundingDate: "2020",
          email: "plantsandpure@gmail.com",
          telephone: "+233596083867",
          address: { "@type": "PostalAddress", addressLocality: "Accra", addressCountry: "GH" },
          sameAs: [CONTACT.instagram, CONTACT.facebook, CONTACT.tiktok],
        }),
      },
    ],
  }),
  component: Home,
});

function SectionHead({ title, kicker, action }: { title: string; kicker?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-6">
      <Reveal>
        {kicker && <p className="type-small font-semibold text-brand">{kicker}</p>}
        <h2 className="type-section mt-2 max-w-2xl">{title}</h2>
      </Reveal>
      {action && <Reveal delay={120}>{action}</Reveal>}
    </div>
  );
}

function Home() {
  return (
    <>
      {/* The ONLY stacked area on the page: the hero stays put and the section after it slides up over it. */}
      <StackedSections>
        <Hero />
        <div id="discover-range" tabIndex={-1} className="scroll-mt-[4.5rem] outline-none lg:navdock:scroll-mt-0">
          <QualityPromise />
        </div>
      </StackedSections>

      {/* Pouches & bottles */}
      <section className="container-page pt-20 sm:pt-28">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <Reveal variant="left" className="lg:col-span-6">
            <div className="relative">
              <Parallax speed={0.04}>
                <img src={PHOTO.pouchesStudio} alt="Plants & Pure spice pouches and a wooden scoop of herbs in a studio" width={1080} height={720} loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-[2rem] object-cover shadow-lift" />
              </Parallax>
              <Parallax speed={-0.07} className="absolute -bottom-8 -right-3 w-[58%] sm:-right-6 sm:w-[48%] lg:w-[46%]">
                <img src={PHOTO.shakerBottles} alt="Plants & Pure spice shaker bottles in a row on a black background" width={887} height={499} loading="lazy" decoding="async" className="aspect-video w-full rounded-[1.25rem] bg-black object-cover object-[50%_59%] border border-white/80 shadow-[0_6px_18px_-8px_rgb(0_0_0/0.35)]" />
              </Parallax>
            </div>
          </Reveal>
          <Reveal variant="right" className="lg:col-span-6 lg:pl-6">
            <p className="type-small font-semibold text-brand">Two ways to buy</p>
            <h2 className="type-section mt-2">Pouches for the pantry. Bottles for the table.</h2>
            <p className="type-body mt-5 max-w-lg text-muted-foreground">
              Our spices come in pouches and in shaker bottles. Choose the pack that suits the way you cook.
            </p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              <div className="rounded-[1.25rem] border border-border bg-surface p-5">
                <p className="type-sub">Pouches</p>
                <p className="type-small mt-2 text-muted-foreground">A pantry-friendly pack for everyday cooking.</p>
              </div>
              <div className="rounded-[1.25rem] border border-border bg-surface p-5">
                <p className="type-sub">Shaker bottles</p>
                <p className="type-small mt-2 text-muted-foreground">Season straight from the bottle, at the stove or the table.</p>
              </div>
            </div>
            <Button asChild variant="pepper" size="lg" className="mt-8">
              <Link to="/shop">
                Browse every pack <ArrowRight />
              </Link>
            </Button>
          </Reveal>
        </div>
      </section>

      {/* Vision, mission and values */}
      <section id="vision-mission-values" aria-labelledby="vmv-heading" className="container-page pt-24 sm:pt-32">
        <Reveal className="max-w-3xl">
          <p className="type-label text-brand">Who we are</p>
          <h2 id="vmv-heading" className="type-section mt-4 text-heading">Where we are going, and what we stand for.</h2>
        </Reveal>
        <div className="mt-10 sm:mt-12">
          <VisionMissionValues />
        </div>
      </section>

      <RecipesPreview />

      {/* Values — EATHI */}
      <section className="container-page pt-24 sm:pt-32">
        <SectionHead kicker="What guides us" title="Five values, one standard: EATHI." />
        <BrandValues />
      </section>

      {/* Company story — genuine company photography, not historical reenactments. */}
      <section className="mt-24 border-y border-border bg-surface-subtle sm:mt-32">
        <div className="container-page py-14 sm:py-20">
          <CompanyStory />
        </div>
      </section>

      {/* Our journey */}
      <section id="our-journey" className="container-page scroll-mt-28 pt-24 sm:pt-32">
        <SectionHead kicker="Our journey so far" title="From a home kitchen to nationwide delivery." />
        <Reveal as="p" delay={80} className="type-lead mt-4 max-w-2xl text-muted-foreground">
          Here's how we've grown, while staying true to our values.
        </Reveal>
        <Reveal delay={120} className="mt-10">
          <JourneyTimeline id="journey-home" />
        </Reveal>
      </section>

      {/* Customer reviews: hidden until enough have been approved */}
      <Testimonials />

      {/* Stockists */}
      <section id="stockists" className="container-page scroll-mt-28 pt-24 sm:pt-32">
        <SectionHead
          kicker="Find us in store"
          title="On the shelves of supermarkets and health shops across Greater Accra."
        />
        <Reveal delay={80} className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {BUSINESS.stockists.map((s) => (
            <div key={s.name} className="rounded-[1.25rem] border border-border bg-surface p-5 transition-colors duration-300 hover:border-pepper/40">
              <p className="type-product">{s.name}</p>
              <p className="type-small mt-2 flex items-start gap-2 text-muted-foreground">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                <span>{s.where.join(", ")}</span>
              </p>
            </div>
          ))}
        </Reveal>
        <Reveal as="p" className="type-small mt-5 text-muted-foreground">
          Stockist list current as at November 2026. Prefer to order direct? Call {CONTACT.phones[0]?.label} or <Link to="/contact" className="font-semibold text-brand underline-offset-4 hover:underline">send us a message</Link>.
        </Reveal>
      </section>

      <ContactPreview />

      {/* Closing banner */}
      <section className="container-page pt-24 sm:pt-32">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <Reveal className="lg:col-span-7">
            <h2 className="type-hero font-light">Healthy living on the go.</h2>
            <p className="type-lead mt-6 max-w-lg text-muted-foreground">Spices, herbs and oils prepared with care in Accra. Order online for delivery or collection, or find us in a store near you.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button asChild variant="pepper" size="lg">
                <Link to="/shop">
                  Start shopping <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/contact">Contact us</Link>
              </Button>
            </div>
          </Reveal>
          <Reveal variant="scale" delay={120} className="relative lg:col-span-5">
            <img src={PHOTO.pouchesRow} alt="A row of Plants & Pure spice pouches" width={1080} height={720} loading="lazy" decoding="async" className="aspect-[3/2] w-full rounded-[1.5rem] object-cover shadow-lift" />
          </Reveal>
        </div>
      </section>
    </>
  );
}
