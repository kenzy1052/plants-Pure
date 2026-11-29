import { describe, expect, it } from "vitest";
import { discoveryItems, discoveryPaused } from "@/lib/discovery";
import type { Product } from "@/lib/types";

const product: Product = {
  id: "published-cinnamon", category_id: "spices", title: "Cinnamon Powder", slug: "real-cinnamon-slug",
  tagline: "Existing database description", price: 35, compare_at_price: null, weight_grams: 100,
  stock: 10, is_featured: true, images: [], category: { name: "Culinary Spices", slug: "culinary-spices" },
};
const moving = { manual: false, hover: false, focus: false, touching: false, open: false, reduced: false, visible: true, hidden: false };

describe("Discovery accuracy", () => {
  it("uses the existing published product slug and description for a matching pack", () => {
    const items = discoveryItems([product]);
    const cinnamon = items.find((item) => item.search === "cinnamon");
    expect(cinnamon?.product?.slug).toBe("real-cinnamon-slug");
    expect(cinnamon?.product?.tagline).toBe("Existing database description");
  });
  it("does not manufacture product details for unpublished studio packs", () => {
    const oil = discoveryItems([product]).find((item) => item.search === "coconut");
    expect(oil?.product).toBeNull();
  });
  it("does not attach a similar product's slug to a different pack", () => {
    const cinnamon = discoveryItems([{ ...product, title: "Cinnamon and ginger blend" }]).find((item) => item.search === "cinnamon");
    expect(cinnamon?.product).toBeNull();
  });
  it("provides a transparent PNG cutout and pack metadata for every company product", () => {
    const items = discoveryItems([product]);
    expect(items).toHaveLength(13);
    for (const item of items) {
      expect(item.cutout).toMatch(/\.png(\?|$)|^data:image\/png/);
      expect(item.packWeight.length).toBeGreaterThan(0);
    }
  });
});
describe("Continuous carousel pause rules", () => {
  it("moves when there are no pause reasons", () => expect(discoveryPaused(moving)).toBe(false));
  it("pauses across the entire hover area", () => expect(discoveryPaused({ ...moving, hover: true })).toBe(true));
  it("pauses for keyboard focus", () => expect(discoveryPaused({ ...moving, focus: true })).toBe(true));
  it("pauses during active touch interaction", () => expect(discoveryPaused({ ...moving, touching: true })).toBe(true));
  it("keeps tap descriptions paused until dismissed", () => expect(discoveryPaused({ ...moving, open: true })).toBe(true));
  it("preserves manual pause when hover ends", () => expect(discoveryPaused({ ...moving, manual: true, hover: false })).toBe(true));
  it("disables automatic motion for reduced motion", () => expect(discoveryPaused({ ...moving, reduced: true })).toBe(true));
  it("stops offscreen motion", () => expect(discoveryPaused({ ...moving, visible: false })).toBe(true));
  it("stops motion in a hidden document", () => expect(discoveryPaused({ ...moving, hidden: true })).toBe(true));
  it("resumes only after both hover and focus leave", () => {
    expect(discoveryPaused({ ...moving, hover: false, focus: true })).toBe(true);
    expect(discoveryPaused({ ...moving, hover: false, focus: false })).toBe(false);
  });
});