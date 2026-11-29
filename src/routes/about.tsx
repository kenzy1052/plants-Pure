import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { Reveal } from "@/components/site/Reveal";
import { Button } from "@/components/ui/button";
import { BUSINESS } from "@/lib/business";
import { BrandValues } from "@/components/site/BrandValues";
import { CompanyStory } from "@/components/site/CompanyStory";
import { JourneyTimeline } from "@/components/site/JourneyTimeline";
import { Testimonials } from "@/components/site/Testimonials";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "Our story | Plants & Pure — Quality spices, herbs and oils" },
      { name: "description", content: "Plants & Pure Limited began in September 2020 in Accra, Ghana, offering wholesome, natural spices, herbs and oils — and supporting women entrepreneurs." },
      { property: "og:title", content: "Our story — Plants & Pure" },
      { property: "og:description", content: "Wholesome, natural products from Accra since 2020." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://www.plantsandpure.com/about" }],
  }),
  component: About,
});

const GLANCE = [
  { label: "Established", value: BUSINESS.foundedLabel },
  { label: "Founder", value: BUSINESS.founder },
  { label: "Industry", value: "Agro-processing: spices, herbs and oils" },
  { label: "Based in", value: "Abladjei, Accra, Ghana" },
];

function About() {
  return (
    <>
      <section className="container-page pt-32 sm:pt-40">
        <p className="type-label text-brand">Plants &amp; Pure · Since {BUSINESS.foundedYear}</p>
        <h1 className="type-page mt-4 text-heading">Our story.</h1>
        <p className="type-lead mt-5 max-w-2xl text-muted-foreground">Natural spices at our heart. Herbs and oils in our range. Healthy living on the go.</p>
        <dl className="mt-10 grid gap-x-8 gap-y-6 border-y border-border py-7 sm:grid-cols-2 lg:grid-cols-4">
          {GLANCE.map((item) => <div key={item.label}><dt className="type-label text-muted-foreground">{item.label}</dt><dd className="type-small mt-2 font-semibold">{item.value}</dd></div>)}
        </dl>
      </section>

      <section className="container-page section-space"><CompanyStory full /></section>

      {/* Our journey */}
      <section className="container-page pb-4">
        <Reveal>
          <p className="type-small font-semibold text-brand">Our journey so far</p>
          <h2 className="type-section mt-2 max-w-2xl">From a home kitchen to nationwide delivery.</h2>
          <p className="type-lead mt-4 max-w-2xl text-muted-foreground">Here's how we've grown, while staying true to our values.</p>
        </Reveal>
        <Reveal delay={100} className="mt-10">
          <JourneyTimeline id="journey" />
        </Reveal>
      </section>

      {/* Purpose — source wording, presented as two editorial columns. */}
      <section className="mt-20 border-y border-border bg-surface-subtle">
        <div className="container-page grid gap-12 py-14 sm:py-20 lg:grid-cols-2 lg:gap-20">
          <div>
            <p className="type-label text-brand">Our mission</p>
            <h2 className="type-sub mt-4 text-heading">Supporting women in business.</h2>
            {BUSINESS.story.mission.map((paragraph) => <p key={paragraph} className="type-body mt-5 text-muted-foreground">{paragraph}</p>)}
          </div>
          <div className="border-t border-border pt-10 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-16">
            <p className="type-label text-brand">Our vision</p>
            <h2 className="type-sub mt-4 text-heading">Healthy living. A growing community.</h2>
            {BUSINESS.story.vision.map((paragraph) => <p key={paragraph} className="type-body mt-5 text-muted-foreground">{paragraph}</p>)}
          </div>
        </div>
      </section>

      <section className="container-page section-space">
        <p className="type-label text-brand">What guides us</p>
        <h2 className="type-section mt-4 text-heading">Five values, one standard: EATHI.</h2>
        <p className="type-body mt-5 max-w-2xl text-muted-foreground">They apply to how we grow, process and sell our products, how we treat our customers and each other, and how we deal with regulators and partners.</p>
        <BrandValues />
      </section>

      {/* Quality commitment */}
      <section>
        <div className="relative">
          <div className="container-page section-space grid items-start gap-12 lg:grid-cols-12">
            <Reveal className="lg:col-span-5">
              <p className="type-small font-semibold text-olive">Quality commitment</p>
              <h2 className="type-section mt-2">Every product is a promise of quality.</h2>
              <p className="type-body mt-4 max-w-md text-muted-foreground">Our customers deserve the best. We apply these principles throughout our operations.</p>
            </Reveal>
            <ul className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
              {BUSINESS.commitments.map((c, i) => (
                <Reveal as="li" key={c} delay={(i % 2) * 90} className="flex items-start gap-3 rounded-[1.25rem] border border-border bg-surface p-5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-lime-gradient text-lime-foreground">
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                  <p className="type-small font-medium">{c}</p>
                </Reveal>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="container-page section-space">
        <div className="grid gap-12 border-t border-border pt-10 lg:grid-cols-2 lg:gap-20">
          <div>
            <p className="type-label text-brand">Our community</p>
            <h2 className="type-sub mt-4">Empowering women entrepreneurs</h2>
            <p className="type-body mt-5 text-muted-foreground">{BUSINESS.community.women}</p>
          </div>
          <div>
            <p className="type-label text-brand">People &amp; planet</p>
            <h2 className="type-sub mt-4">Sustainable practices</h2>
            <p className="type-body mt-5 text-muted-foreground">Caring for the planet is part of who we are. We aim to reflect this in:</p>
            <ul className="mt-4 divide-y divide-border border-y border-border">
              {BUSINESS.community.sustainability.map((item) => <li key={item} className="type-small py-3">{item}</li>)}
            </ul>
          </div>
        </div>
      </section>

      <Testimonials />

      <section className="container-page pt-24 pb-8 text-center sm:pb-12">
        <Reveal>
          <h2 className="type-section mx-auto max-w-2xl">Healthy living on the go.</h2>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild variant="pepper" size="lg">
              <Link to="/shop">
                Shop now <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link to="/contact">Get in touch</Link>
            </Button>
          </div>
        </Reveal>
      </section>
    </>
  );
}
