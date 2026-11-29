import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import { BUSINESS } from "@/lib/business";
import { Button } from "@/components/ui/button";

type Station = { x: number; y: number; labelPos: "above" | "below" };

/** Winding botanical path coordinates inside the 1000x132 SVG stage. */
const VIEW_W = 1000;
const VIEW_H = 132;
const STATIONS: readonly Station[] = [
  { x: 70, y: 82, labelPos: "below" },
  { x: 242, y: 42, labelPos: "above" },
  { x: 414, y: 86, labelPos: "below" },
  { x: 586, y: 40, labelPos: "above" },
  { x: 758, y: 84, labelPos: "below" },
  { x: 930, y: 44, labelPos: "above" },
] as const;

const PATH_D =
  "M 70 82 C 128 82, 184 42, 242 42 C 300 42, 356 86, 414 86 C 472 86, 528 40, 586 40 C 644 40, 700 84, 758 84 C 816 84, 872 44, 930 44";

/** Time the red line takes to travel from one node to the next. */
const TRAVEL_MS = 3600;
/** Pause while a node glows, before the line moves on. */
const PAUSE_MS = 1000;
/** Quicker walk used when a visitor picks a year themselves. */
const JUMP_MS = 760;
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;

function measureStationLengths(path: SVGPathElement): { total: number; lengths: number[] } {
  const total = path.getTotalLength();
  const samples = 240;
  const lengths = STATIONS.map((station, i) => {
    if (i === 0) return 0;
    if (i === STATIONS.length - 1) return total;
    let bestLen = (total * i) / (STATIONS.length - 1);
    let bestDist = Infinity;
    for (let s = 0; s <= samples; s++) {
      const len = (total * s) / samples;
      const pt = path.getPointAtLength(len);
      const dist = (pt.x - station.x) ** 2 + (pt.y - station.y) ** 2;
      if (dist < bestDist) { bestDist = dist; bestLen = len; }
    }
    return bestLen;
  });
  return { total, lengths };
}

/**
 * Winding-path timeline. A red line travels from node to node; each node glows on arrival, holds
 * for a second, then the line moves on. At the last year it turns round and travels back, and keeps
 * going back and forth. It rests while offscreen, when paused, and for reduced-motion visitors.
 */
export function JourneyTimeline({ id = "journey" }: { id?: string }) {
  const items = BUSINESS.journey;
  const last = items.length - 1;
  const sectionRef = useRef<HTMLElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const trailRef = useRef<SVGSVGElement>(null);
  const walkerRef = useRef<HTMLSpanElement>(null);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const metricsRef = useRef<{ total: number; lengths: number[] } | null>(null);
  const lengthRef = useRef(0);
  const jumpRef = useRef<number | null>(null);
  /** Where the automatic walk has got to; kept in a ref so pausing mid-way resumes exactly there. */
  const walk = useRef({ node: 0, direction: 1 as 1 | -1, phase: "pause" as "pause" | "travel", elapsed: 0 });

  const [active, setActive] = useState(0);
  const [heading, setHeading] = useState<number | null>(null);
  const [arrival, setArrival] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [inView, setInView] = useState(false);
  const [reduced, setReduced] = useState(false);
  const current = items[active];

  /** Draws the red line up to `len` along the path and puts the glowing head at its tip. */
  const applyPosition = useCallback((len: number) => {
    lengthRef.current = len;
    const path = pathRef.current;
    const metrics = metricsRef.current;
    if (!path || !metrics) return;
    const clamped = Math.max(0, Math.min(metrics.total, len));
    const pt = path.getPointAtLength(clamped);
    const x = (pt.x / VIEW_W) * 100;
    const trail = trailRef.current;
    // The path only ever runs left to right, so clipping by x reveals exactly the travelled part.
    if (trail) trail.style.clipPath = `inset(-1rem ${(100 - x).toFixed(3)}% -1rem -1rem)`;
    const walker = walkerRef.current;
    if (walker) {
      walker.style.left = `${x.toFixed(3)}%`;
      walker.style.top = `${((pt.y / VIEW_H) * 100).toFixed(3)}%`;
    }
  }, []);

  const stopJump = useCallback(() => {
    if (jumpRef.current !== null) { cancelAnimationFrame(jumpRef.current); jumpRef.current = null; }
  }, []);

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const syncMotion = () => {
      const isReduced = media?.matches ?? false;
      setReduced(isReduced);
      if (isReduced) setAutoPlay(false);
    };
    syncMotion();
    media?.addEventListener?.("change", syncMotion);
    const path = pathRef.current;
    if (path && typeof path.getTotalLength === "function") {
      metricsRef.current = measureStationLengths(path);
      applyPosition(metricsRef.current.lengths[0] ?? 0);
    }
    const node = sectionRef.current;
    let observer: IntersectionObserver | undefined;
    if (!node || typeof IntersectionObserver === "undefined") {
      setInView(true);
    } else {
      observer = new IntersectionObserver(([entry]) => {
        const seen = entry?.isIntersecting ?? false;
        setInView(seen);
        // Replay the glow so a visitor arriving at a resting node sees it light up.
        if (seen && walk.current.phase === "pause") setArrival((n) => n + 1);
      }, { threshold: 0.25 });
      observer.observe(node);
    }
    return () => {
      media?.removeEventListener?.("change", syncMotion);
      observer?.disconnect();
      stopJump();
    };
  }, [applyPosition, stopJump]);

  // The automatic walk: pause on a node, travel to the next, turn round at either end.
  useEffect(() => {
    if (!autoPlay || !inView || reduced) return;
    stopJump();
    let raf = 0;
    let previous: number | null = null;
    const tick = (now: number) => {
      // A hidden tab freezes frames; cap the step so the line never leaps on return.
      const step = previous === null ? 0 : Math.min(64, now - previous);
      previous = now;
      const state = walk.current;
      state.elapsed += step;
      const lengths = metricsRef.current?.lengths;
      if (state.phase === "pause") {
        applyPosition(lengths?.[state.node] ?? 0);
        if (state.elapsed >= PAUSE_MS) {
          if (state.node >= last) state.direction = -1;
          else if (state.node <= 0) state.direction = 1;
          state.phase = "travel";
          state.elapsed = 0;
          setHeading(state.node + state.direction);
        }
      } else {
        const target = state.node + state.direction;
        const t = Math.min(1, state.elapsed / TRAVEL_MS);
        const from = lengths?.[state.node] ?? 0;
        const to = lengths?.[target] ?? 0;
        applyPosition(from + (to - from) * easeInOutSine(t));
        if (t >= 1) {
          state.node = target;
          state.phase = "pause";
          state.elapsed = 0;
          setHeading(null);
          setActive(target);
          setArrival((n) => n + 1);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [applyPosition, autoPlay, inView, last, reduced, stopJump]);

  if (!current) return null;

  const selectManual = (index: number, focus = false) => {
    const target = Math.max(0, Math.min(last, index));
    stopJump();
    setAutoPlay(false);
    setHeading(null);
    setActive(target);
    setArrival((n) => n + 1);
    walk.current = { node: target, direction: target >= walk.current.node ? 1 : -1, phase: "pause", elapsed: 0 };
    const to = metricsRef.current?.lengths[target] ?? 0;
    if (reduced) applyPosition(to);
    else {
      const from = lengthRef.current;
      let start: number | null = null;
      const tick = (now: number) => {
        start ??= now;
        const t = Math.min(1, (now - start) / JUMP_MS);
        applyPosition(from + (to - from) * easeInOutSine(t));
        jumpRef.current = t < 1 ? requestAnimationFrame(tick) : null;
      };
      jumpRef.current = requestAnimationFrame(tick);
    }
    if (focus) tabs.current[target]?.focus();
  };

  const onKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next: number;
    switch (event.key) {
      case "ArrowRight": case "ArrowDown": next = (index + 1) % items.length; break;
      case "ArrowLeft": case "ArrowUp": next = (index - 1 + items.length) % items.length; break;
      case "Home": next = 0; break;
      case "End": next = last; break;
      default: return;
    }
    event.preventDefault();
    selectManual(next, true);
  };

  return (
    <section ref={sectionRef} id={id} aria-label="Our journey so far" className="pp-journey scroll-mt-28" data-walking={heading !== null} data-active-year={current.year}>
      {/* Winding journey path with interactive year nodes */}
      <div className="pp-journey-map">
        <svg className="pp-journey-svg" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="none" aria-hidden="true">
          <path ref={pathRef} d={PATH_D} className="pp-journey-track-base" vectorEffect="non-scaling-stroke" />
        </svg>
        <svg ref={trailRef} className="pp-journey-svg pp-journey-trail" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="none" aria-hidden="true">
          <path d={PATH_D} className="pp-journey-track-active" vectorEffect="non-scaling-stroke" />
        </svg>

        <div role="tablist" aria-label="Milestones" className="pp-journey-nodes">
          {items.map((item, index) => {
            const station = STATIONS[index] ?? { x: 70, y: 66, labelPos: "below" as const };
            const isCurrent = active === index;
            const isReached = index <= active;
            return (
              <button
                key={item.year}
                ref={(node) => { tabs.current[index] = node; }}
                id={`${id}-tab-${index}`}
                role="tab"
                type="button"
                aria-selected={isCurrent}
                aria-controls={`${id}-panel-${index}`}
                tabIndex={isCurrent ? 0 : -1}
                data-state={isCurrent ? "active" : isReached ? "reached" : "upcoming"}
                data-label-pos={station.labelPos}
                data-arriving={heading === index}
                style={{ left: `${(station.x / VIEW_W) * 100}%`, top: `${(station.y / VIEW_H) * 100}%` }}
                className="pp-journey-node"
                onClick={() => selectManual(index)}
                onKeyDown={(event) => onKey(event, index)}
              >
                <span aria-hidden="true" className="pp-journey-node-dot">
                  {isCurrent && (
                    <span key={arrival}>
                      <span className="pp-journey-glow" />
                      <span className="pp-journey-ripple" />
                    </span>
                  )}
                </span>
                <span className="pp-journey-node-year">{item.year}</span>
              </button>
            );
          })}
        </div>
        <span
          ref={walkerRef}
          aria-hidden="true"
          className="pp-journey-walker"
          style={{ left: `${((STATIONS[0]?.x ?? 70) / VIEW_W) * 100}%`, top: `${((STATIONS[0]?.y ?? 82) / VIEW_H) * 100}%` }}
        />
      </div>

      <div className="pp-journey-stage">
        <div className="pp-journey-date" aria-hidden="true">
          <span className="type-label text-muted-foreground">Milestone</span>
          <span key={current.year} className="pp-journey-year text-heading">{current.year}</span>
          <span className="type-label text-brand">{active === last ? "Present" : `Chapter ${String(active + 1).padStart(2, "0")}`}</span>
        </div>
        <div className="pp-journey-panels">
          {items.map((item, index) => (
            <article key={item.year} id={`${id}-panel-${index}`} role="tabpanel"
              aria-labelledby={`${id}-tab-${index}`} hidden={index !== active} tabIndex={0} className="pp-journey-chapter">
              <p className="type-label text-brand">{item.label}</p>
              <h3 className="type-section mt-4 text-heading">{item.title}</h3>
              <p className="type-body mt-5 max-w-xl text-muted-foreground">{item.body}</p>
            </article>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <p className="type-small text-muted-foreground" aria-live={autoPlay ? "off" : "polite"} aria-atomic="true">
            <span className="font-semibold text-foreground">{String(active + 1).padStart(2, "0")}</span> / {String(items.length).padStart(2, "0")}
          </p>
          <span className="hidden text-border sm:inline" aria-hidden="true">·</span>
          <p className="type-small hidden text-muted-foreground sm:inline">2020 — 2026</p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            type="button"
            disabled={reduced}
            aria-label={autoPlay ? "Pause journey" : "Play journey"}
            onClick={() => { setAutoPlay((v) => !v); }}
            className="gap-1.5"
          >
            {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{autoPlay ? "Pause" : "Play"}</span>
          </Button>
          <Button variant="outline" size="icon" aria-label="Previous milestone" title="Previous milestone" disabled={active === 0} onClick={() => selectManual(active - 1)}><ArrowLeft /></Button>
          <Button variant="outline" size="icon" aria-label="Next milestone" title="Next milestone" disabled={active === last} onClick={() => selectManual(active + 1)}><ArrowRight /></Button>
        </div>
      </div>
    </section>
  );
}
