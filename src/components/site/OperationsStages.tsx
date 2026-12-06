import { useRef, useState, type KeyboardEvent } from "react";
import { BadgeCheck, Cog, Sparkles, Sprout, Truck, type LucideIcon } from "lucide-react";
import { PhotoSlot } from "@/components/site/PhotoSlot";
import { operationsPhoto } from "@/lib/editorial-images";
import "./home-sections.css";
import "./operations.css";

type Point = { title: string; body: string };

type Stage = {
  id: "sourcing" | "cleaning" | "processing" | "distributing" | "certifications";
  label: string;
  Icon: LucideIcon;
  /** Base name of the photograph in src/assets/operations/ (without extension). */
  photo?: string;
  headline: string;
  paragraphs: string[];
  points: Point[];
  pointsLabel: string;
  numbered?: boolean;
  note?: string;
};

/** The five stages, in order. Copy follows the brief; no figures, partners or claims are invented. */
const STAGES: Stage[] = [
  {
    id: "sourcing",
    label: "Sourcing",
    Icon: Sprout,
    photo: "sourcing",
    headline: "Quality begins at the source.",
    paragraphs: [
      "At Plants & Pure, we work with carefully selected farmers and trusted agricultural suppliers to obtain the natural ingredients that form the foundation of our products. We value strong relationships with our agricultural partners and place great importance on the quality, freshness and suitability of the raw materials we receive.",
      "By paying attention to where our ingredients come from, we establish the foundation for products our customers can trust.",
    ],
    pointsLabel: "What guides our sourcing",
    points: [
      { title: "Quality raw materials", body: "Every product starts with ingredients chosen for their quality." },
      { title: "Reliable relationships", body: "We build lasting relationships with farmers and suppliers we can depend on." },
      { title: "Careful selection", body: "Ingredients are chosen for their quality and their suitability for the product they will become." },
      { title: "Responsible sourcing", body: "We aim for dependable supply relationships that are sustained over time." },
    ],
  },
  {
    id: "cleaning",
    label: "Cleaning",
    Icon: Sparkles,
    photo: "cleaning",
    headline: "Clean ingredients, handled with care.",
    paragraphs: [
      "Before anything is processed, raw ingredients such as ginger, garlic and other spices are inspected and cleaned. This careful preparation is an essential part of protecting the quality and hygiene of every product we make.",
      "Each batch is checked as it arrives, so that what moves on to the next stage is ready for it.",
    ],
    pointsLabel: "How we prepare ingredients",
    points: [
      { title: "Inspection", body: "Incoming raw materials are inspected when they arrive." },
      { title: "Removal of impurities", body: "Dirt and unwanted foreign materials are removed." },
      { title: "Proper cleaning", body: "Ingredients are cleaned and prepared before further processing." },
      { title: "Hygienic handling", body: "We pay close attention to hygiene and careful product handling throughout." },
    ],
  },
  {
    id: "processing",
    label: "Processing",
    Icon: Cog,
    photo: "processing",
    headline: "From raw ingredient to finished product.",
    paragraphs: [
      "Once cleaned, ingredients are transformed into the finished products you find in our range. Each product has its own requirements, so the stages below are applied according to what each ingredient needs rather than in the same way for every product.",
    ],
    pointsLabel: "The stages of processing",
    numbered: true,
    points: [
      { title: "Preparation", body: "Ingredients are prepared for processing, ready for the stages that follow." },
      { title: "Dehydration and drying", body: "Suitable ingredients are dried to reduce their moisture and prepare them for further processing." },
      { title: "Grinding", body: "Where required, dried ingredients are ground to the appropriate consistency." },
      { title: "Packaging", body: "Finished products are packaged to maintain their quality and protect them until they reach you." },
    ],
    note: "Not every product passes through every stage.",
  },
  {
    id: "distributing",
    label: "Distributing",
    Icon: Truck,
    photo: "distributing",
    headline: "Reliably delivered, with the same care.",
    paragraphs: [
      "Our care does not stop when a product is packed. Finished Plants & Pure products are handled carefully, prepared for distribution and made available to customers through dependable supply arrangements.",
      "We want our products to be easy to find, and to reach customers in the condition we intended.",
    ],
    pointsLabel: "Our commitment",
    points: [
      { title: "Careful handling", body: "Finished products are handled with care at every step." },
      { title: "Prepared for distribution", body: "Products are packaged and prepared so they are ready to travel." },
      { title: "Reliable supply", body: "We work to keep supply arrangements dependable." },
      { title: "Accessible to customers", body: "We are committed to making our products accessible to the people who want them." },
    ],
  },
  {
    id: "certifications",
    label: "Certifications",
    Icon: BadgeCheck,
    headline: "Approved by Ghana's Food and Drugs Authority.",
    paragraphs: [
      "Plants & Pure is approved by Ghana's Food and Drugs Authority (FDA), the national regulator for food and drugs.",
      "Regulatory approval matters because it shows that a product has been reviewed against national requirements designed to protect consumers. It reflects our commitment to product quality, to safety, and to meeting the regulatory requirements that apply to our products.",
    ],
    pointsLabel: "",
    points: [],
  },
];

/**
 * Verified certifications. Only add an entry here once management has confirmed it, with the real
 * logo supplied by the issuing body. Never invent names, logos, approval numbers or accreditations.
 */
type Certification = { id: string; label: string; authority: string; logoBase: string; logoAlt: string };
const CERTIFICATIONS: Certification[] = [
  {
    id: "ghana-fda",
    label: "FDA APPROVED",
    authority: "Food and Drugs Authority, Ghana",
    logoBase: "ghana-fda-logo",
    logoAlt: "Ghana Food and Drugs Authority logo",
  },
];

function CertificationCards() {
  return (
    <ul className="grid gap-5 sm:grid-cols-2" aria-label="Certifications">
      {CERTIFICATIONS.map((c) => (
        <li key={c.id} className="flex flex-col border border-border bg-surface">
          <PhotoSlot
            src={operationsPhoto(c.logoBase)}
            alt={c.logoAlt}
            filename={`${c.logoBase}.webp`}
            fit="contain"
            className="aspect-[4/3] border-0 bg-white"
          />
          <div className="flex items-center gap-3 border-t border-border p-5">
            <BadgeCheck className="h-6 w-6 shrink-0 text-brand" strokeWidth={1.5} aria-hidden="true" />
            <div>
              <p className="type-label text-brand">{c.label}</p>
              <p className="type-small mt-1 text-muted-foreground">{c.authority}</p>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function StagePanel({ stage }: { stage: Stage }) {
  const isCert = stage.id === "certifications";
  return (
    <div className="pp-ops-panel grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
      <div className={isCert ? "lg:order-2" : undefined}>
        {isCert ? (
          <CertificationCards />
        ) : (
          <PhotoSlot
            src={stage.photo ? operationsPhoto(stage.photo) : undefined}
            alt={`${stage.label} at Plants & Pure`}
            filename={`${stage.photo}.webp`}
            className="aspect-[4/3] w-full"
            width={1200}
            height={900}
          />
        )}
      </div>

      <div className={isCert ? "lg:order-1" : undefined}>
        <h2 className="type-section text-heading">{stage.label}</h2>
        <div className="mt-5 max-w-prose space-y-4">
          {stage.paragraphs.map((p) => (
            <p key={p} className="type-body text-muted-foreground">{p}</p>
          ))}
        </div>

        {stage.points.length > 0 && (
          <div className="mt-8 border-t border-border pt-6">
            <p className="type-label text-muted-foreground">{stage.pointsLabel}</p>
            {stage.numbered ? (
              <ol className="mt-4 space-y-4">
                {stage.points.map((pt, i) => (
                  <li key={pt.title} className="flex gap-4">
                    <span className="font-display w-8 shrink-0 text-2xl leading-none text-brand" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                    <div>
                      <h3 className="type-small font-semibold text-heading">{pt.title}</h3>
                      <p className="type-small mt-1 text-muted-foreground">{pt.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <ul className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2">
                {stage.points.map((pt) => (
                  <li key={pt.title} className="border-l-2 border-brand pl-4">
                    <h3 className="type-small font-semibold text-heading">{pt.title}</h3>
                    <p className="type-small mt-1 text-muted-foreground">{pt.body}</p>
                  </li>
                ))}
              </ul>
            )}
            {stage.note && <p className="type-small mt-5 italic text-muted-foreground">{stage.note}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

export function OperationsStages() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const stage = STAGES[active] ?? STAGES[0]!;

  const select = (i: number, focus = false) => {
    setActive(i);
    const el = tabs.current[i];
    if (!el) return;
    if (focus) el.focus({ preventScroll: true });
    el.scrollIntoView?.({ block: "nearest", inline: "center", behavior: "smooth" });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const last = STAGES.length - 1;
    let next: number | null = null;
    if (e.key === "ArrowRight") next = active === last ? 0 : active + 1;
    else if (e.key === "ArrowLeft") next = active === 0 ? last : active - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    if (next === null) return;
    e.preventDefault();
    select(next, true);
  };

  return (
    <section aria-label="How we operate" className="container-page pb-24 sm:pb-32">
      <div role="tablist" aria-label="Operations stages" className="pp-ops-tabs" onKeyDown={onKeyDown}>
        {STAGES.map(({ id, label, Icon }, i) => (
          <button
            key={id}
            ref={(el) => { tabs.current[i] = el; }}
            type="button"
            role="tab"
            id={`ops-tab-${id}`}
            aria-selected={active === i}
            aria-controls="ops-panel"
            tabIndex={active === i ? 0 : -1}
            className="pp-recipe-tab"
            onClick={() => select(i)}
          >
            <Icon aria-hidden="true" strokeWidth={1.25} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div id="ops-panel" role="tabpanel" aria-labelledby={`ops-tab-${stage.id}`} className="mt-12 sm:mt-16">
        <StagePanel key={stage.id} stage={stage} />
      </div>
    </section>
  );
}
