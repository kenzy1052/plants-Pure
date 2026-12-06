import { useId, useState, type ReactNode, type SVGProps } from "react";
import { ChevronDown, Eye, Scale } from "lucide-react";
import { BUSINESS } from "@/lib/business";
import { Reveal } from "@/components/site/Reveal";
import "./home-sections.css";

/** Flag planted on a mountain peak. Drawn to match the 24px / 1.5 stroke lucide icons next to it. */
function MountainFlag(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M2 21 10 8l4.5 7 2.5-3.5L22 21Z" />
      <path d="M10 8V2.5" />
      <path d="M10 2.5h5l-1.4 1.8L15 6h-5" />
    </svg>
  );
}

type Item = { key: string; title: string; icon: ReactNode; body: ReactNode };

const ITEMS: Item[] = [
  {
    key: "vision",
    title: "Our Vision",
    icon: <Eye className="h-9 w-9" strokeWidth={1.5} aria-hidden="true" />,
    body: BUSINESS.story.vision.map((p) => (
      <p key={p} className="type-body text-muted-foreground">{p}</p>
    )),
  },
  {
    key: "mission",
    title: "Our Mission",
    icon: <MountainFlag className="h-9 w-9" />,
    body: BUSINESS.story.mission.map((p) => (
      <p key={p} className="type-body text-muted-foreground">{p}</p>
    )),
  },
  {
    key: "values",
    title: "Our Values",
    icon: <Scale className="h-9 w-9" strokeWidth={1.5} aria-hidden="true" />,
    body: (
      <dl className="space-y-4">
        {BUSINESS.values.map((v) => (
          <div key={v.name}>
            <dt className="type-small font-semibold text-heading">{v.name}</dt>
            <dd className="type-body text-muted-foreground">{v.body}</dd>
          </div>
        ))}
      </dl>
    ),
  },
];

/** Exclusive accordion in a row: one item open at a time (Vision opens first); clicking the open item closes it. */
export function VisionMissionValues() {
  const [open, setOpen] = useState<string | null>("vision");
  const uid = useId();
  return (
    <div className="pp-vmv">
      {ITEMS.map((item, i) => {
        const isOpen = open === item.key;
        const btnId = `${uid}-${item.key}-btn`;
        const panelId = `${uid}-${item.key}-panel`;
        return (
          <Reveal key={item.key} delay={i * 80} className="pp-vmv-item" data-open={isOpen}>
            <h3>
              <button type="button" id={btnId} className="pp-vmv-trigger" aria-expanded={isOpen} aria-controls={panelId} onClick={() => setOpen(isOpen ? null : item.key)}>
                <span className="pp-vmv-icon">{item.icon}</span>
                <span className="pp-vmv-title font-display">{item.title}</span>
                <span className="pp-vmv-chevron"><ChevronDown aria-hidden="true" /></span>
              </button>
            </h3>
            <div id={panelId} role="region" aria-labelledby={btnId} className="pp-vmv-panel" aria-hidden={!isOpen}>
              <div>
                <div className="pp-vmv-body space-y-4" inert={!isOpen}>{item.body}</div>
              </div>
            </div>
          </Reveal>
        );
      })}
    </div>
  );
}
