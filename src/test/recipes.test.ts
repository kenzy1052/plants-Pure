import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { STUDIO_RANGE } from "@/assets/company";
import {
  MAIN_COURSE,
  PRODUCT_NAMES,
  RECIPES,
  RECIPE_CATEGORIES,
  SALADS,
  SMOOTHIES_AND_DESSERTS,
  getRecipe,
  ingredientLabel,
  recipeNeighbours,
} from "@/lib/recipes";
import { routeTree } from "@/routeTree.gen";

/** Every piece of recipe text a visitor can read. */
function recipeText(r: (typeof RECIPES)[number]): string[] {
  return [
    r.title,
    r.intro,
    r.serving ?? "",
    ...(r.callouts ?? []).flatMap((c) => [c.title, c.body]),
    ...r.ingredientGroups.flatMap((g) => [g.heading ?? "", g.note ?? "", ...g.items.flatMap((i) => [ingredientLabel(i), i.note ?? ""])]),
    ...r.steps,
    ...r.productUses.map((u) => u.use),
  ];
}

describe("Recipe collection", () => {
  it("has 11 recipes: 6 salads, 2 main courses, 3 smoothies and desserts", () => {
    expect(RECIPES).toHaveLength(11);
    expect(SALADS).toHaveLength(6);
    expect(MAIN_COURSE).toHaveLength(2);
    expect(SMOOTHIES_AND_DESSERTS).toHaveLength(3);
    expect(RECIPE_CATEGORIES.map((c) => c.label)).toEqual(["Salads", "Main Course", "Smoothies & Desserts"]);
  });

  it("keeps the six salads, the two main courses and the three smoothies and desserts, in order", () => {
    expect(SALADS.map((r) => r.title)).toEqual([
      "Spicy Chicken Salad",
      "Healthy Chicken Caesar Salad",
      "Classic Greek Salad",
      "Avocado Garden Salad",
      "Crunchy Plantain Garden Salad",
      "Cinnamon & Ginger Fruit Salad",
    ]);
    expect(MAIN_COURSE.map((r) => r.title)).toEqual(["Ghanaian Waakye", "Ghanaian Jollof Rice"]);
    expect(SMOOTHIES_AND_DESSERTS.map((r) => r.title)).toEqual([
      "Pineapple & Ginger Smoothie",
      "Banana & Cinnamon Oat Smoothie",
      "Cinnamon & Honey Baked Apples",
    ]);
  });

  it("references the exact image file names supplied for each recipe", () => {
    expect(RECIPES.map((r) => r.photo)).toEqual([
      "spicy-chicken-salad.webp",
      "healthy-chicken-caesar-salad.webp",
      "classic-greek-salad.webp",
      "avocado-garden-salad.webp",
      "crunchy-plantain-garden-salad.webp",
      "cinnamon-ginger-fruit-salad.webp",
      "ghanaian-waakye.webp",
      "peri-peri-jollof-rice.webp",
      "pineapple-ginger-smoothie.webp",
      "banana-cinnamon-oat-smoothie.webp",
      "cinnamon-honey-baked-apples.webp",
    ]);
  });

  it("uses lowercase, hyphen-separated slugs and lowercase .webp photo names", () => {
    for (const r of RECIPES) {
      expect(r.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(r.photo).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*\.webp$/);
      // The jollof photograph keeps the file name it was supplied with.
      if (r.slug !== "ghanaian-jollof-rice") expect(r.photo).toBe(`${r.slug}.webp`);
    }
    expect(new Set(RECIPES.map((r) => r.slug)).size).toBe(RECIPES.length);
  });

  it("gives every recipe a description, a preparation time, ingredients and numbered steps", () => {
    for (const r of RECIPES) {
      expect(r.intro.length, r.slug).toBeGreaterThan(20);
      expect(r.prepTime, r.slug).not.toBe("");
      expect(r.cardTime, r.slug).not.toBe("");
      expect(r.ingredientGroups.flatMap((g) => g.items).length, r.slug).toBeGreaterThan(3);
      expect(r.steps.length, r.slug).toBeGreaterThanOrEqual(6);
    }
  });
});

describe("Plants & Pure product names", () => {
  const fullNames = Object.values(PRODUCT_NAMES).sort((a, b) => b.length - a.length);

  it("only uses Plants & Pure products that are real ingredients of the recipe", () => {
    for (const r of RECIPES) {
      expect(r.productUses.length, r.slug).toBeGreaterThan(0);
      const inIngredients = new Set(r.ingredientGroups.flatMap((g) => g.items).flatMap((i) => (i.product ? [i.product] : [])));
      for (const u of r.productUses) expect(inIngredients.has(u.product), `${r.slug} lists ${u.product}`).toBe(true);
      for (const p of inIngredients) expect(r.productUses.some((u) => u.product === p), `${r.slug} explains ${p}`).toBe(true);
    }
  });

  it("matches the products in the company range (Thyme and Chilli Powder are named in the brief but not in the range list yet)", () => {
    const range = new Set<string>(STUDIO_RANGE.map((p) => p.name));
    const notInRange = Object.keys(PRODUCT_NAMES).filter((k) => !range.has(k));
    expect(notInRange).toEqual(["Thyme powder", "Chilli powder"]);
  });

  it("always writes the complete name, 'Plants & Pure [Product Name]'", () => {
    for (const r of RECIPES) {
      for (const text of recipeText(r)) {
        let rest = text;
        for (const n of fullNames) rest = rest.split(n).join("");
        // Whatever is left may mention the brand in general ("Plants & Pure products"), but no product may
        // appear with the brand name cut off.
        expect(rest, `${r.slug}: "${text}"`).not.toMatch(/Plants & Pure (?!products|additions|ingredients)/);
        expect(rest, `${r.slug}: "${text}"`).not.toMatch(/\b(Thyme|Onion|Garlic|Ginger|Cinnamon|Rosemary|Cloves) Powder\b/i);
        expect(rest, `${r.slug}: "${text}"`).not.toMatch(/\b(Black|White) Pepper\b/);
        expect(rest, `${r.slug}: "${text}"`).not.toMatch(/Coconut Oil|Waakye Leaves Powder/);
      }
    }
  });

  it("names the waakye powder exactly as briefed", () => {
    expect(PRODUCT_NAMES["Sorghum (waakye leaves) powder"]).toBe("Plants & Pure Sorghum/Waakye Leaves Powder");
    expect(PRODUCT_NAMES["Ground black pepper"]).toBe("Plants & Pure Black Pepper");
    expect(PRODUCT_NAMES["Virgin coconut oil"]).toBe("Plants & Pure Coconut Oil");
  });

  it("does not force a product into recipes where it does not belong", () => {
    for (const r of [...SMOOTHIES_AND_DESSERTS, getRecipe("cinnamon-ginger-fruit-salad")!]) {
      const products = r.productUses.map((u) => u.product);
      expect(products.every((p) => p === "Cinnamon powder" || p === "Ginger powder"), r.slug).toBe(true);
    }
  });
});

describe("Main Course recipes", () => {
  const waakye = getRecipe("ghanaian-waakye")!;
  const jollof = getRecipe("ghanaian-jollof-rice")!;
  const labels = (r: typeof waakye) => r.ingredientGroups.flatMap((g) => g.items).map((i) => ingredientLabel(i));

  it("uses the waakye powder in place of the traditional leaves, with no leaves in the ingredients", () => {
    const line = waakye.ingredientGroups.flatMap((g) => g.items).find((i) => i.product === "Sorghum (waakye leaves) powder");
    expect(line?.note).toBe("in place of the traditional waakye leaves");
    expect(labels(waakye).some((l) => /leaves/i.test(l) && !/Plants & Pure/.test(l))).toBe(false);
  });

  it("never mentions the videos or suggested quantities to visitors", () => {
    for (const r of [waakye, jollof]) {
      expect(r.callouts, r.slug).toBeUndefined();
      expect(r.serves ?? "", r.slug).not.toMatch(/suggest/i);
      for (const text of recipeText(r)) expect(text, r.slug).not.toMatch(/video|suggested/i);
    }
  });

  it("is called Ghanaian Jollof Rice, not peri-peri", () => {
    expect(jollof.title).toBe("Ghanaian Jollof Rice");
    for (const text of recipeText(jollof)) expect(text).not.toMatch(/peri/i);
  });

  it("seasons the jollof with Plants & Pure garlic, chilli and all spice blend, plus the stock cube", () => {
    const items = jollof.ingredientGroups.flatMap((g) => g.items);
    const products = items.flatMap((i) => (i.product ? [i.product] : []));
    expect(products).toEqual(expect.arrayContaining(["Garlic powder", "Chilli powder", "All spice blend"]));
    expect(products).not.toContain("Onion powder");
    expect(labels(jollof)).toContain("stock cube");
    expect(labels(jollof).some((l) => /garlic cloves?|chilli peppers|^garlic$/i.test(l))).toBe(false);
    expect(items.filter((i) => /red onion/.test(i.item ?? "")).length).toBe(2);
  });

  it("has full, detailed preparation steps", () => {
    expect(waakye.steps.length).toBeGreaterThanOrEqual(10);
    expect(jollof.steps.length).toBeGreaterThanOrEqual(12);
  });

  it("follows the jollof sequence: blend, brown chicken, fry onions and paste, add sauce, water, then rice", () => {
    const at = (re: RegExp) => jollof.steps.findIndex((s) => re.test(s));
    const order = [/blender/, /Brown the chicken/, /finely chopped red onion/, /tomato paste/, /blended pepper mixture/, /Add the water/, /washed rice/];
    const idx = order.map(at);
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
  });
});

describe("Recipe navigation", () => {
  it("links each recipe to a previous and next one within its own category", () => {
    expect(recipeNeighbours("spicy-chicken-salad")?.prev.slug).toBe("cinnamon-ginger-fruit-salad");
    expect(recipeNeighbours("cinnamon-ginger-fruit-salad")?.next.slug).toBe("spicy-chicken-salad");
    expect(recipeNeighbours("ghanaian-waakye")?.next.slug).toBe("ghanaian-jollof-rice");
    expect(recipeNeighbours("ghanaian-jollof-rice")?.next.slug).toBe("ghanaian-waakye");
    expect(getRecipe("nope")).toBeUndefined();
    expect(recipeNeighbours("nope")).toBeUndefined();
  });

  it("routes /recipes/<slug> for every recipe, without breaking /recipes", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    for (const r of RECIPES) {
      const last = router.matchRoutes(`/recipes/${r.slug}`).at(-1);
      expect(last?.routeId, r.slug).toBe("/recipes_/$slug");
    }
    expect(router.matchRoutes("/recipes").at(-1)?.routeId).toBe("/recipes");
  });
});
