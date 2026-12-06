import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { CONTACT } from "@/lib/business";
import { Reveal } from "@/components/site/Reveal";
import { Button } from "@/components/ui/button";
import "./home-sections.css";

/** Flat contact block. All details come from CONTACT in src/lib/business.ts (the existing site data). */
export function ContactPreview() {
  const rows = [
    { label: "Email", value: CONTACT.email, href: `mailto:${CONTACT.email}` },
    { label: "Phone", value: CONTACT.phones[0]!.label, href: `tel:${CONTACT.phones[0]!.tel}` },
    { label: "Location", value: CONTACT.location },
    { label: "Hours", value: CONTACT.hours },
  ];
  return (
    <section id="get-in-touch" aria-labelledby="contact-heading" className="container-page pt-24 sm:pt-32">
      <div className="grid gap-10 border-t border-border pt-12 lg:grid-cols-12 lg:gap-16">
        <Reveal className="lg:col-span-6">
          <p className="type-label text-brand">Contact us</p>
          <h2 id="contact-heading" className="type-section mt-4 text-heading">Get in touch.</h2>
          <p className="type-body mt-5 max-w-md text-muted-foreground">
            Questions about our spices, herbs and oils, an order, or where to find us? We'd love to hear from you.
          </p>
          <Button asChild variant="pepper" size="lg" className="mt-8">
            <Link to="/contact">
              Send us a message <ArrowRight />
            </Link>
          </Button>
        </Reveal>
        <Reveal delay={100} className="lg:col-span-6">
          <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {rows.map((r) => (
              <div key={r.label}>
                <dt className="type-label text-muted-foreground">{r.label}</dt>
                <dd className="type-body mt-2 break-words text-foreground">
                  {r.href ? <a href={r.href} className="underline-offset-4 hover:text-brand hover:underline">{r.value}</a> : r.value}
                </dd>
              </div>
            ))}
          </dl>
          <p className="type-small mt-8 text-muted-foreground">
            Follow us{" "}
            <a href={CONTACT.instagram} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline-offset-4 hover:underline">{CONTACT.instagramHandle}</a>
            {" · "}
            <a href={CONTACT.tiktok} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline-offset-4 hover:underline">{CONTACT.tiktokHandle}</a>
          </p>
        </Reveal>
      </div>
    </section>
  );
}
