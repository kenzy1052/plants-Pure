import h1_340 from "./hero-1-340.png";
import h1_640 from "./hero-1-640.png";
import h1_720 from "./hero-1-720.png";
import h1_1024 from "./hero-1-1024.png";
import h1_1280 from "./hero-1-1280.png";
import h1_1530 from "./hero-1-1530.png";
import h2_340 from "./hero-2-340.png";
import h2_640 from "./hero-2-640.png";
import h2_720 from "./hero-2-720.png";
import h2_1024 from "./hero-2-1024.png";
import h2_1280 from "./hero-2-1280.png";
import h2_1530 from "./hero-2-1530.png";
import h3_340 from "./hero-3-340.png";
import h3_640 from "./hero-3-640.png";
import h3_720 from "./hero-3-720.png";
import h3_1024 from "./hero-3-1024.png";
import h3_1280 from "./hero-3-1280.png";
import h3_1530 from "./hero-3-1530.png";
import h4_340 from "./hero-4-340.png";
import h4_640 from "./hero-4-640.png";
import h4_720 from "./hero-4-720.png";
import h4_1024 from "./hero-4-1024.png";
import h4_1280 from "./hero-4-1280.png";
import h4_1530 from "./hero-4-1530.png";

export type HeroWidth = 340 | 640 | 720 | 1024 | 1280 | 1530;
export type HeroSlide = { id: string; alt: string; src: Record<HeroWidth, string> };

/** Smallest viewport width each variant serves; the same breakpoints drive `hero-carousel.css`. */
export const HERO_BREAKPOINTS: readonly HeroWidth[] = [1530, 1280, 1024, 720, 640];

/**
 * Art-directed banners (`hero-{slide}-{width}.png`): the text printed on each banner was
 * recomposed per screen band, never cropped or regenerated.
 *  - 340, 640   portrait   (720x1440, 1080x1500)  phones, 100svh frame
 *  - 720        4:3        (1600x1200)            tablets, frame follows the art ratio
 *  - 1024+      landscape  (1280x853 .. 2000x1081) desktops, 100svh frame
 */
export const HERO_SLIDES: readonly HeroSlide[] = [
  {
    id: "healthy-living",
    alt: "Healthy living on the go — spice pouches and a pepper shaker on a wooden table in a sunny green landscape",
    src: { 340: h1_340, 640: h1_640, 720: h1_720, 1024: h1_1024, 1280: h1_1280, 1530: h1_1530 },
  },
  {
    id: "pure-goodness",
    alt: "Pure Goodness in every meal — Plants & Pure ground black pepper and curry powder jars with fresh herbs",
    src: { 340: h2_340, 640: h2_640, 720: h2_720, 1024: h2_1024, 1280: h2_1280, 1530: h2_1530 },
  },
  {
    id: "difference-looking-for",
    alt: "The difference you are looking for — Plants & Pure barbeque blend, coconut oil, onion and rosemary powders",
    src: { 340: h3_340, 640: h3_640, 720: h3_720, 1024: h3_1024, 1280: h3_1280, 1530: h3_1530 },
  },
  {
    id: "difference-you-need",
    alt: "The difference you need: pure, natural, flavorful — Plants & Pure anise seeds, cinnamon and onion powder on red",
    src: { 340: h4_340, 640: h4_640, 720: h4_720, 1024: h4_1024, 1280: h4_1280, 1530: h4_1530 },
  },
];
