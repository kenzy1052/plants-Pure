/**
 * Animated hand-over between the desktop top bar and the floating dock.
 *
 * To dock: the bar's contents are drawn into the "Use dock" circle, the circle drops, bounces and
 * settles at the dock's anchor, then draws its menu lines.
 * To top bar: the menu circle springs up to the top-right corner and stretches into the full bar.
 *
 * A temporary overlay performs the motion. The real navigation is switched underneath it and is
 * revealed once the overlay has landed, so an interrupted animation always ends in a valid state.
 */
import { setNavMode, type NavMode } from "@/lib/nav-mode";

/** Diameter and radius of the travelling circle; matches the collapsed dock button. */
const SIZE = 56;
const R = SIZE / 2;
const SETTLE = "cubic-bezier(0.16, 1, 0.3, 1)";

const GATHER_MS = 600;
const SPREAD_MS = 680;

type Point = { x: number; y: number };
/** Centre position and squash/stretch of the travelling circle. */
type Pose = Point & { sx: number; sy: number };
type Segment = { ms: number; pose: (u: number) => Pose };
type Item = Point & { node: HTMLElement; opacity: number };

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (from: number, to: number, n: number) => {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const px = (n: number) => `${n.toFixed(2)}px`;

/** cubic-bezier(x1, y1, x2, y2) as a function of time. */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s ** 2 * (1 - s) + s ** 3;
  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let low = 0;
    let high = 1;
    for (let i = 0; i < 24; i += 1) {
      const mid = (low + high) / 2;
      if (at(x1, x2, mid) < t) low = mid;
      else high = mid;
    }
    return at(y1, y2, (low + high) / 2);
  };
}

const gatherEase = bezier(0.6, 0, 0.2, 1);
const spreadEase = bezier(0.65, 0, 0.15, 1);
const flightEase = bezier(0.55, 0, 0.2, 1);

/** Eases through [time, value] stops. */
function track(stops: ReadonlyArray<readonly [number, number]>, t: number) {
  let [fromT, fromV] = stops[0] ?? [0, 0];
  for (const [toT, toV] of stops) {
    if (t <= toT) return toT === fromT ? toV : lerp(fromV, toV, smooth(fromT, toT, t));
    [fromT, fromV] = [toT, toV];
  }
  return fromV;
}

/** Builds evenly spaced keyframes from a function of progress (0 to 1). */
function sample(ms: number, frame: (t: number) => Keyframe): Keyframe[] {
  const steps = Math.max(2, Math.ceil(ms / 8));
  return Array.from({ length: steps + 1 }, (_, i) => frame(i / steps));
}

function createRun() {
  const animations: Animation[] = [];
  return {
    play(target: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
      animations.push(target.animate(frames, { fill: "both", ...options }));
    },
    /** Resolves when everything played so far has finished; rejects if stopped. */
    done: () => Promise.all(animations.map((a) => a.finished)),
    stop: () => animations.forEach((a) => a.cancel()),
  };
}
type Run = ReturnType<typeof createRun>;

function div(className: string, parent: Element) {
  const node = document.createElement("div");
  node.className = className;
  parent.append(node);
  return node;
}

function centre(node: Element): Point {
  const rect = node.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/** Reads the real navigation and builds the overlay that stands in for it. */
function buildScene() {
  const header = document.querySelector<HTMLElement>("[data-pp-topnav]");
  const headerSurface = header?.firstElementChild;
  const anchor = document.querySelector<HTMLElement>("[data-pp-dock-anchor] nav");
  const dockSurface = document.querySelector<HTMLElement>("[data-pp-dock-surface]");
  const menuIcon = anchor?.querySelector('[aria-controls="pp-dock-items"] svg');
  if (!header || !headerSurface || !anchor || !dockSurface || !menuIcon) return null;

  const barStyle = getComputedStyle(headerSurface);
  const headerShadow = getComputedStyle(header).boxShadow;
  const dockStyle = getComputedStyle(dockSurface);
  const bottomLine = `0px 1px 0px 0px ${barStyle.borderBottomColor}`;
  const look = {
    barColor: barStyle.backgroundColor,
    barShadow: headerShadow && headerShadow !== "none" ? `${bottomLine}, ${headerShadow}` : bottomLine,
    dockColor: dockStyle.backgroundColor,
    dockShadow: dockStyle.boxShadow || "none",
  };

  const layer = div("pp-morph", document.body);
  layer.setAttribute("aria-hidden", "true");
  layer.setAttribute("inert", "");
  const floor = div("pp-morph-floor", layer);
  const ripple = div("pp-morph-ripple", layer);
  const pill = div("pp-morph-pill", layer);
  pill.style.backdropFilter = barStyle.backdropFilter;
  const icon = menuIcon.cloneNode(true) as SVGElement;
  pill.append(icon);
  const lines = Array.from(icon.children) as SVGElement[];
  lines.forEach((line) => line.setAttribute("pathLength", "1"));

  // A copy of the bar's contents, without ids, laid out exactly where the real bar sits.
  const bar = header.cloneNode(true) as HTMLElement;
  bar.removeAttribute("data-pp-topnav");
  bar.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
  bar.classList.add("pp-morph-bar");
  // Set inline: the CSS minifier folds `translate: none` into `transform`, losing the override.
  bar.style.setProperty("translate", "none", "important");
  layer.append(bar);

  const toggle = bar.querySelector("[data-pp-dock-toggle]");
  const copy = bar.firstElementChild;
  if (!toggle || !copy) {
    layer.remove();
    return null;
  }
  const bounds = copy.getBoundingClientRect();
  const items: Item[] = [];
  bar.querySelectorAll<HTMLElement>("[data-pp-morph-item]").forEach((node) => {
    const opacity = Number(getComputedStyle(node).opacity || 1);
    if (!node.getBoundingClientRect().width || opacity < 0.01) {
      node.style.visibility = "hidden";
      return;
    }
    items.push({ node, opacity, ...centre(node) });
  });

  return {
    layer,
    floor,
    ripple,
    pill,
    lines,
    items,
    look,
    /** Centre of the "Use dock" button in the top bar. */
    corner: centre(toggle),
    /** Centre of the collapsed floating dock. */
    dock: centre(anchor),
    width: bounds.width,
    height: bounds.height,
  };
}
type Scene = NonNullable<ReturnType<typeof buildScene>>;

function placeCircle(pill: HTMLElement, at: Point) {
  Object.assign(pill.style, { left: px(at.x - R), top: px(at.y - R), width: px(SIZE), height: px(SIZE) });
}

/** The bar closes into the corner circle ("gather") or opens out of it ("spread"). */
function stretchBar(scene: Scene, run: Run, direction: "gather" | "spread", ms: number) {
  const { corner, width, height, pill, items, look } = scene;
  const gathering = direction === "gather";
  /** How open the bar is: 1 is the full bar, 0 is the circle. */
  const openness = (t: number) => (gathering ? 1 - gatherEase(t) : spreadEase(t));

  run.play(
    pill,
    sample(ms, (t) => {
      const k = openness(t);
      // The bar stays a floating pill for most of the way and only sits flush at full width.
      const flush = smooth(0.62, 1, k);
      const left = lerp(corner.x - R, 0, k);
      const right = lerp(corner.x + R, width, k);
      return {
        left: px(left),
        top: px(lerp(corner.y - R, 0, flush)),
        width: px(right - left),
        height: px(lerp(SIZE, height, flush)),
        borderRadius: px(lerp(R, 0, flush)),
      };
    }),
    { duration: ms },
  );

  const bar = { backgroundColor: look.barColor, boxShadow: look.barShadow };
  const circle = { backgroundColor: look.dockColor, boxShadow: look.dockShadow };
  run.play(
    pill,
    gathering
      ? [bar, { ...bar, offset: 0.18 }, { ...circle, offset: 0.82 }, circle]
      : [circle, { ...circle, offset: 0.1 }, { ...bar, offset: 0.72 }, bar],
    { duration: ms },
  );

  // Contents scale towards the circle together with the bar, so nothing ever leaves it.
  const furthest = Math.max(1, ...items.map((item) => Math.abs(item.x - corner.x)));
  for (const item of items) {
    const far = Math.abs(item.x - corner.x) / furthest;
    run.play(
      item.node,
      sample(ms, (t) => {
        const own = gathering ? clamp(t * (1 + 0.22 * far)) : clamp((t - 0.16 * far) / (1 - 0.16 * far));
        const k = openness(own);
        const dx = (corner.x - item.x) * (1 - k);
        const dy = (corner.y - item.y) * (1 - k);
        return {
          transform: `translate(${px(dx)}, ${px(dy)}) scale(${(0.2 + 0.8 * k).toFixed(4)})`,
          opacity: item.opacity * smooth(0.14, 0.66, k),
        };
      }),
      { duration: ms },
    );
  }
}

/** Plays a chain of poses on the circle and returns where it is at any moment. */
function choreograph(run: Run, pill: HTMLElement, base: Point, segments: Segment[], delay = 0) {
  const total = segments.reduce((sum, s) => sum + s.ms, 0);
  const poseAt = (ms: number) => {
    let rest = ms;
    for (const segment of segments) {
      if (rest <= segment.ms) return segment.pose(clamp(rest / segment.ms));
      rest -= segment.ms;
    }
    return segments[segments.length - 1]!.pose(1);
  };
  run.play(
    pill,
    sample(total, (t) => {
      const p = poseAt(t * total);
      return { transform: `translate(${px(p.x - base.x)}, ${px(p.y - base.y)}) scale(${p.sx.toFixed(4)}, ${p.sy.toFixed(4)})` };
    }),
    { duration: total, delay },
  );
  return { total, poseAt };
}

async function toDock(scene: Scene, run: Run) {
  const { corner, dock, pill, lines, floor, ripple } = scene;
  placeCircle(pill, corner);
  stretchBar(scene, run, "gather", GATHER_MS);

  const LIFT = 12;
  const drop = Math.max(1, dock.y - (corner.y - LIFT));
  const fallMs = clamp(Math.sqrt(drop / 420) * 400, 300, 480);
  const first = Math.min(drop * 0.22, 100);
  const second = first * 0.27;

  /** Impact: the circle flattens against its resting line, then pushes off again. */
  const contact = (ms: number, squash: number, enter: number, exit: number): Segment => ({
    ms,
    pose: (u) => {
      const sy = track([[0, enter], [0.45, 1 - squash], [1, exit]], u);
      return { x: dock.x, y: dock.y + Math.sin(Math.PI * u) * (1 - sy) * R, sx: 1 + (1 - sy) * 0.82, sy };
    },
  });
  const hop = (rise: number, stretch: number): Segment => ({
    ms: 2 * fallMs * Math.sqrt(rise / drop),
    pose: (u) => {
      const speed = Math.abs(1 - 2 * u);
      return { x: dock.x, y: dock.y - 4 * rise * u * (1 - u), sx: 1 - stretch * 0.7 * speed, sy: 1 + stretch * speed };
    },
  });

  const segments: Segment[] = [
    // The circle swallows the last of the bar...
    { ms: 170, pose: (u) => {
      const s = track([[0, 1], [0.42, 1.2], [0.74, 0.93], [1, 1]], u);
      return { ...corner, sx: s, sy: s };
    } },
    // ...hops...
    { ms: 100, pose: (u) => {
      const bulge = Math.sin(Math.PI * u) * 0.07;
      return { x: corner.x, y: corner.y - LIFT * Math.sin((u * Math.PI) / 2), sx: 1 + bulge, sy: 1 - bulge };
    } },
    // ...and falls.
    { ms: fallMs, pose: (u) => {
      const speed = u ** 1.5;
      return {
        x: lerp(corner.x, dock.x, smooth(0, 1, u)),
        y: corner.y - LIFT + drop * u * u,
        sx: 1 - 0.17 * speed,
        sy: 1 + 0.25 * speed,
      };
    } },
    contact(95, 0.32, 1.25, 1.14),
    hop(first, 0.13),
    contact(75, 0.19, 1.13, 1.07),
    hop(second, 0.06),
    contact(65, 0.08, 1.06, 1.02),
    { ms: 130, pose: (u) => {
      const sy = track([[0, 1.02], [0.5, 0.975], [1, 1]], u);
      return { ...dock, sx: 1 + (1 - sy) * 0.8, sy };
    } },
  ];

  const start = GATHER_MS - 70;
  const { total, poseAt } = choreograph(run, pill, corner, segments, start);
  const timeOf = (index: number) => segments.slice(0, index).reduce((sum, s) => sum + s.ms, 0);
  const firstImpact = start + timeOf(3);
  const secondImpact = start + timeOf(5);

  // A soft shadow marks the landing spot and tightens as the circle gets close to it.
  Object.assign(floor.style, { left: px(dock.x - R), top: px(dock.y + R - 2) });
  run.play(
    floor,
    sample(total, (t) => {
      const near = clamp(1 - Math.abs(dock.y - poseAt(t * total).y) / 220);
      return {
        opacity: 0.34 * near ** 2 * (1 - smooth(0.86, 1, t)),
        transform: `scale(${(0.4 + 0.6 * near).toFixed(4)})`,
      };
    }),
    { duration: total, delay: start },
  );

  Object.assign(ripple.style, { left: px(dock.x - R), top: px(dock.y - R) });
  run.play(
    ripple,
    [
      { opacity: 0.6, transform: "scale(1)" },
      { opacity: 0, transform: "scale(2.3)" },
    ],
    { duration: 560, delay: firstImpact + 30, easing: SETTLE, fill: "none" },
  );

  // Three dots stretch into the menu lines.
  lines.forEach((line, i) => {
    run.play(
      line,
      [
        { opacity: 0, strokeDasharray: "0 1", strokeDashoffset: "-0.5" },
        { opacity: 1, strokeDasharray: "0 1", strokeDashoffset: "-0.5", offset: 0.22 },
        { opacity: 1, strokeDasharray: "1 1", strokeDashoffset: "0" },
      ],
      { duration: 380, delay: secondImpact + i * 65, easing: SETTLE },
    );
  });

  // Logo and account buttons arrive in the corners once the circle has left.
  document.querySelectorAll("[data-pp-dock-chrome]").forEach((node, i) => {
    run.play(
      node,
      [
        { opacity: 0, transform: "translateY(-14px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: 560, delay: start + 370 + i * 90, easing: SETTLE, fill: "backwards" },
    );
  });

  await run.done();
}

async function toTop(scene: Scene, run: Run) {
  const { corner, dock, pill, lines, items } = scene;
  placeCircle(pill, corner);
  Object.assign(pill.style, { backgroundColor: scene.look.dockColor, boxShadow: scene.look.dockShadow });
  items.forEach((item) => (item.node.style.opacity = "0"));
  lines.forEach((line) => (line.style.opacity = "1"));

  const ANTICIPATE = 150;
  const FLIGHT = 520;
  const crouch = 0.25;
  const curve = Math.min(56, Math.abs(corner.y - dock.y) * 0.12);

  const { total } = choreograph(run, pill, corner, [
    // Crouch...
    { ms: ANTICIPATE, pose: (u) => {
      const sy = 1 - crouch * Math.sin((u * Math.PI) / 2);
      return { x: dock.x, y: dock.y + (1 - sy) * R, sx: 1 + (1 - sy) * 0.82, sy };
    } },
    // ...spring up along a gentle curve...
    { ms: FLIGHT, pose: (u) => {
      const e = flightEase(u);
      const speed = Math.sin(Math.PI * e);
      const recover = smooth(0, 0.22, u);
      return {
        x: lerp(dock.x, corner.x, e) - curve * speed,
        y: lerp(dock.y, corner.y, e) + crouch * R * (1 - recover),
        sx: lerp(1 + crouch * 0.82, 1, recover) - 0.2 * speed,
        sy: lerp(1 - crouch, 1, recover) + 0.3 * speed,
      };
    } },
    // ...bump softly into the corner...
    { ms: 250, pose: (u) => {
      const sy = track([[0, 1], [0.28, 0.79], [0.58, 1.09], [0.8, 0.96], [1, 1]], u);
      return { x: corner.x, y: corner.y - Math.sin(Math.PI * u) * Math.max(0, 1 - sy) * R, sx: 1 + (1 - sy) * 0.82, sy };
    } },
    // ...and rest there for a beat.
    { ms: 110, pose: () => ({ ...corner, sx: 1, sy: 1 }) },
  ]);

  document.querySelectorAll<HTMLElement>("[data-pp-dock-chrome]").forEach((node) => {
    const isUtilities = node.dataset["ppDockChrome"] === "utilities";
    run.play(
      node,
      [
        { opacity: 1, transform: "translateY(0)" },
        { opacity: 0, transform: "translateY(-14px)" },
      ],
      { duration: isUtilities ? 280 : 360, delay: isUtilities ? 0 : total - 400, easing: "ease-in", fill: "forwards" },
    );
  });

  await run.done();

  lines.forEach((line, i) => {
    run.play(
      line,
      [
        { opacity: 1, strokeDasharray: "1 1", strokeDashoffset: "0" },
        { opacity: 1, strokeDasharray: "0 1", strokeDashoffset: "-0.5", offset: 0.7 },
        { opacity: 0, strokeDasharray: "0 1", strokeDashoffset: "-0.5" },
      ],
      { duration: 230, delay: i * 30, easing: "ease-out" },
    );
  });
  items.forEach((item) => (item.node.style.opacity = ""));
  stretchBar(scene, run, "spread", SPREAD_MS);

  // The caller switches the page to the top bar now that the overlay covers it.
  await run.done();
}

function canAnimate() {
  return (
    typeof Element.prototype.animate === "function" &&
    window.matchMedia?.("(min-width: 1024px)").matches === true &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

const pause = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

let busy = false;

/**
 * Switches desktop navigation with the morph animation. Falls back to an instant switch for
 * reduced motion. `waitMs` lets the open dock fold away before the circle takes off.
 */
export async function switchNav(target: NavMode, { waitMs = 0 } = {}): Promise<void> {
  if (busy) return;
  if (!canAnimate()) {
    setNavMode(target);
    return;
  }
  busy = true;
  const root = document.documentElement;
  const run = createRun();
  let layer: HTMLElement | undefined;
  // A resize moves every measured position, so jump straight to the result.
  let interrupted = false;
  const interrupt = () => {
    interrupted = true;
    run.stop();
  };
  window.addEventListener("resize", interrupt);
  try {
    if (waitMs) {
      root.dataset["navMorph"] = "wait";
      await pause(waitMs);
    }
    const scene = interrupted ? null : buildScene();
    if (scene) {
      layer = scene.layer;
      root.dataset["navMorph"] = "run";
      if (target === "dock") {
        setNavMode("dock");
        await toDock(scene, run);
      } else {
        await toTop(scene, run);
      }
    }
  } catch (error) {
    if (!interrupted) console.warn("Navigation animation skipped", error);
  } finally {
    window.removeEventListener("resize", interrupt);
    // Reveal the real navigation with transitions off, then drop the overlay in the same frame.
    root.dataset["navMorph"] = "landing";
    setNavMode(target);
    layer?.remove();
    run.stop();
    void root.offsetWidth;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (root.dataset["navMorph"] === "landing") delete root.dataset["navMorph"];
      }),
    );
    busy = false;
  }
}
