import { STUDIO_RANGE } from "@/assets/company";
import type { Product } from "@/lib/types";

export type DiscoveryItem = {
  key: string;
  name: string;
  image: string;
  cutout: string;
  search: string;
  packCategory: string;
  packWeight: string;
  tone: "warm" | "sand" | "spice" | "herb" | "oil";
  product: Product | null;
};

const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Editorial labels are printed on company packs; only published database rows supply details and slugs. */
export function discoveryItems(products: Product[]): DiscoveryItem[] {
  const items: DiscoveryItem[] = STUDIO_RANGE.map((photo) => {
    const product = products.find((p) => normalize(p.title) === normalize(photo.name)) ?? null;
    return {
      key: product?.id ?? photo.search,
      name: product?.title ?? photo.name,
      image: photo.src,
      cutout: photo.cutout,
      search: photo.search,
      packCategory: photo.packCategory,
      packWeight: photo.packWeight,
      tone: photo.tone,
      product,
    };
  });
  return items;
}

export function discoveryPaused(state: {
  manual: boolean; hover: boolean; focus: boolean; touching: boolean;
  open: boolean; reduced: boolean; visible: boolean; hidden: boolean;
}): boolean {
  return state.manual || state.hover || state.focus || state.touching || state.open || state.reduced || !state.visible || state.hidden;
}