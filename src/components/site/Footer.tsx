import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowUp, Clock, Facebook, Instagram, Mail, MapPin, Phone } from "lucide-react";
import { BUSINESS, CONTACT } from "@/lib/business";
import { testimonialsQuery, testimonialsVisible } from "@/lib/testimonials";
import { Logo } from "./Logo";
import { SubscribeForm } from "./SubscribeForm";
import "./growth.css";
import "./footer.css";

function LinkedinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" />
    </svg>
  );
}

function TiktokIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M19.6 6.7a5.6 5.6 0 0 1-3.4-1.9 5.6 5.6 0 0 1-1.3-3.1h-3.4v13.4a2.8 2.8 0 1 1-2-2.7V9.1a6.2 6.2 0 1 0 5.4 6.1V9.4a9 9 0 0 0 4.7 1.5V7.5a5.6 5.6 0 0 1-.1-.8z" />
    </svg>
  );
}

const SOCIALS = [
  { href: CONTACT.tiktok, label: "TikTok", handle: CONTACT.tiktokHandle, icon: <TiktokIcon className="h-5 w-5" /> },
  { href: CONTACT.instagram, label: "Instagram", handle: CONTACT.instagramHandle, icon: <Instagram className="h-5 w-5" /> },
  { href: CONTACT.facebook, label: "Facebook", handle: "Plants & Pure", icon: <Facebook className="h-5 w-5" /> },
  { href: CONTACT.linkedin, label: "LinkedIn", handle: "Plants & Pure Limited", icon: <LinkedinIcon className="h-5 w-5" /> },
] as const;

export function Footer() {
  const reviews = useQuery(testimonialsQuery());
  const showReviews = testimonialsVisible(reviews.data);

  return (
    <footer className="pp-footer">
      <div className="container-page">
        {/* Join the circle */}
        <div id="subscribe" className="pp-footer-join scroll-mt-28">
          <div>
            <p className="pp-footer-eyebrow">Join the Plants &amp; Pure circle</p>
            <h2 className="pp-footer-title">
              Be the first <em>to know.</em>
            </h2>
          </div>
          <div>
            <p className="pp-footer-copy">
              Fresh batches, new ranges (cereals are coming!), kitchen tips and members-only offers, sent to your inbox only when it's worth your time.
            </p>
            <div className="mt-6">
              <SubscribeForm />
            </div>
            <p className="pp-footer-fine">No spam, ever. Unsubscribe with one click.</p>
          </div>
        </div>

        <div className="pp-footer-grid">
          <div className="pp-footer-brand">
            <Logo className="h-24" />
            <p className="pp-footer-copy mt-5 max-w-sm">{BUSINESS.descriptor}</p>
            <p className="pp-footer-copy mt-5 max-w-sm">
              Be a part of our growing family, and help our business by liking, sharing and subscribing to all our social media handles.
            </p>
            <ul className="mt-6 flex flex-wrap items-center gap-3">
              {SOCIALS.map((s) => (
                <li key={s.label}>
                  <a href={s.href} target="_blank" rel="noreferrer noopener" className="pp-footer-social" aria-label={`${s.label}: ${s.handle}`} title={s.label}>
                    {s.icon}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <nav aria-label="Shop">
            <p className="pp-footer-heading">Shop</p>
            <ul className="pp-footer-list">
              <li><Link to="/shop" className="link-line">All products</Link></li>
              <li><Link to="/shop" search={{ category: "culinary-spices" }} className="link-line">Spices</Link></li>
              <li><Link to="/shop" search={{ category: "herbal-infusions" }} className="link-line">Herbs</Link></li>
              <li><Link to="/shop" search={{ category: "pure-botanical-oils" }} className="link-line">Natural oils</Link></li>
            </ul>
          </nav>

          <nav aria-label="Help">
            <p className="pp-footer-heading">Help</p>
            <ul className="pp-footer-list">
              <li><Link to="/track" className="link-line">Track an order</Link></li>
              <li><Link to="/account" className="link-line">My account</Link></li>
              <li><Link to="/contact" className="link-line">Contact us</Link></li>
              <li><Link to="/about" className="link-line">Our story</Link></li>
              {showReviews && <li><Link to="/testimonials" className="link-line">Customer reviews</Link></li>}
              <li><Link to="/" hash="stockists" activeOptions={{ includeHash: true }} className="link-line">Find us in store</Link></li>
            </ul>
          </nav>

          <div className="pp-footer-contact">
            <p className="pp-footer-heading">Get in touch</p>
            <ul className="pp-footer-list">
              <li><MapPin aria-hidden="true" /><span>{CONTACT.location}</span></li>
              <li><Clock aria-hidden="true" /><span>{CONTACT.hours}</span></li>
              <li><Mail aria-hidden="true" /><a href={`mailto:${CONTACT.email}`} className="link-line break-all">{CONTACT.email}</a></li>
              <li>
                <Phone aria-hidden="true" />
                <span className="flex flex-col items-start gap-1.5">
                  {CONTACT.phones.map((p) => (
                    <a key={p.tel} href={`tel:${p.tel}`} className="link-line tabular-nums">{p.label}</a>
                  ))}
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <p aria-hidden="true" className="pp-footer-wordmark">Plants &amp; Pure</p>

      <div className="container-page">
        <div className="pp-footer-bottom">
          <p>© {BUSINESS.foundedYear}–{new Date().getFullYear()} {BUSINESS.legalName}. All rights reserved.</p>
          <p>Prices in Ghana cedis (GH₵)</p>
          <button type="button" className="pp-footer-top" onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })}>
            Back to top
            <span aria-hidden="true"><ArrowUp /></span>
          </button>
        </div>
      </div>
    </footer>
  );
}
