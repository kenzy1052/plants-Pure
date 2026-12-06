/**
 * Plants & Pure's own photography (supplied by the company). No AI-generated or stock imagery is
 * used anywhere on the site. Product shots are studio frames on black; the flat-lays are the
 * company's pouch range.
 */
import logo from "./logo.png";
import cinnamon from "./cinnamon.webp";
import garlic from "./garlic.webp";
import curry from "./curry.webp";
import ginger from "./ginger.webp";
import whitePepper from "./white-pepper.webp";
import blackPepper from "./black-pepper.webp";
import allSpice from "./all-spice.webp";
import aniseSeed from "./anise-seed.webp";
import aniseSeedTwo from "./anise-seed-2.webp";
import rosemary from "./rosemary.webp";
import cloves from "./cloves.webp";
import onion from "./onion.webp";
import sorghum from "./sorghum.webp";
import coconutOilBottle from "./coconut-oil-bottle.webp";
import coconutOilJar from "./coconut-oil-jar.webp";
import flatlayPouches from "./flatlay-pouches.webp";
import flatlayChili from "./flatlay-chili.webp";
import pouchesScoop from "./pouches-scoop.webp";
import pouchesStudio from "./pouches-studio.webp";
import pouchesRow from "./pouches-row.webp";
import shakerBottles from "./shaker-bottles.jpg";
import cinnamonCutout from "./cutouts/cinnamon.png";
import garlicCutout from "./cutouts/garlic.png";
import curryCutout from "./cutouts/curry.png";
import gingerCutout from "./cutouts/ginger.png";
import whitePepperCutout from "./cutouts/white-pepper.png";
import blackPepperCutout from "./cutouts/black-pepper.png";
import allSpiceCutout from "./cutouts/all-spice.png";
import aniseSeedCutout from "./cutouts/anise-seed.png";
import rosemaryCutout from "./cutouts/rosemary.png";
import clovesCutout from "./cutouts/cloves.png";
import onionCutout from "./cutouts/onion.png";
import sorghumCutout from "./cutouts/sorghum.png";
import coconutOilCutout from "./cutouts/coconut-oil-bottle.png";

export const PHOTO = {
  logo,
  cinnamon,
  garlic,
  curry,
  ginger,
  whitePepper,
  blackPepper,
  allSpice,
  aniseSeed,
  aniseSeedTwo,
  rosemary,
  cloves,
  onion,
  sorghum,
  coconutOilBottle,
  coconutOilJar,
  flatlayPouches,
  flatlayChili,
  pouchesScoop,
  pouchesStudio,
  pouchesRow,
  shakerBottles,
} as const;

/** Studio bottle shots, labelled exactly as printed on each pack. Used for the range rail. */
export const STUDIO_RANGE = [
  { name: "Cinnamon powder", src: cinnamon, cutout: cinnamonCutout, search: "cinnamon", packCategory: "Spice", packWeight: "2.64 oz (75g)", tone: "warm" },
  { name: "Garlic powder", src: garlic, cutout: garlicCutout, search: "garlic", packCategory: "Spice", packWeight: "2.47 oz (70g)", tone: "sand" },
  { name: "Curry powder", src: curry, cutout: curryCutout, search: "curry", packCategory: "Spice", packWeight: "2.64 oz (75g)", tone: "spice" },
  { name: "Ginger powder", src: ginger, cutout: gingerCutout, search: "ginger", packCategory: "Spice", packWeight: "2.46 oz (70g)", tone: "sand" },
  { name: "Ground white pepper", src: whitePepper, cutout: whitePepperCutout, search: "white pepper", packCategory: "Spice", packWeight: "2.47 oz (70g)", tone: "sand" },
  { name: "Ground black pepper", src: blackPepper, cutout: blackPepperCutout, search: "black pepper", packCategory: "Spice", packWeight: "2.47 oz (70g)", tone: "warm" },
  { name: "All spice blend", src: allSpice, cutout: allSpiceCutout, search: "all spice", packCategory: "Spice", packWeight: "2.64 oz (75g)", tone: "spice" },
  { name: "Anise seeds", src: aniseSeedTwo, cutout: aniseSeedCutout, search: "anise", packCategory: "Spice", packWeight: "2.29 oz (65g)", tone: "warm" },
  { name: "Rosemary powder", src: rosemary, cutout: rosemaryCutout, search: "rosemary", packCategory: "Herb", packWeight: "2.12 oz (60g)", tone: "herb" },
  { name: "Cloves powder", src: cloves, cutout: clovesCutout, search: "cloves", packCategory: "Spice", packWeight: "2.29 oz (65g)", tone: "spice" },
  { name: "Onion powder", src: onion, cutout: onionCutout, search: "onion", packCategory: "Spice", packWeight: "2.64 oz (75g)", tone: "sand" },
  { name: "Sorghum (waakye leaves) powder", src: sorghum, cutout: sorghumCutout, search: "sorghum", packCategory: "Herb", packWeight: "2.11 oz (60g)", tone: "herb" },
  { name: "Virgin coconut oil", src: coconutOilBottle, cutout: coconutOilCutout, search: "coconut", packCategory: "Natural oil", packWeight: "250ml (8.454 oz)", tone: "oil" },
] as const;

/**
 * When a product has no image in the database yet, fall back to the company's own studio photo
 * for it (matched on the product title) instead of a blank placeholder.
 */
const FALLBACKS: [RegExp, string][] = [
  [/cinnamon/i, cinnamon],
  [/garlic/i, garlic],
  [/curry/i, curry],
  [/ginger/i, ginger],
  [/white\s*pepper/i, whitePepper],
  [/black\s*pepper/i, blackPepper],
  [/all\s*spice/i, allSpice],
  [/anise/i, aniseSeed],
  [/rosemary/i, rosemary],
  [/clove/i, cloves],
  [/onion/i, onion],
  [/sorghum|waakye/i, sorghum],
  [/coconut/i, coconutOilBottle],
];
export function companyPhotoFor(title: string): string | null {
  for (const [re, src] of FALLBACKS) if (re.test(title)) return src;
  return null;
}
