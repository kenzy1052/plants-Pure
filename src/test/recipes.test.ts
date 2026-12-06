import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { STUDIO_RANGE } from "@/assets/company";
import { RECIPES, STARTERS_AND_SALADS, getRecipe, recipeNeighbours } from "@/lib/recipes";
import { routeTree } from "@/routeTree.gen";

describe("Starters & Salads recipes", () => {
  it("has the five homepage titles, in order", () => {
    expect(STARTERS_AND_SALADS.map((r) => r.title)).toEqual([
      "Garden Herb Salad",
      "Spiced Chickpea Salad",
      "Ginger Citrus Starter",
      "Cinnamon Carrot Soup",
      "Chilli Lime Slaw",
    ]);
  });

  it("uses lowercase, hyphen-separated slugs and matching .webp photo names", () => {
    for (const r of RECIPES) {
      expect(r.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(r.photo).toBe(`${r.slug}.webp`);
    }
  });

  it("only uses Plants & Pure products that exist in the range, and each is a real ingredient", () => {
    const range = new Set<string>(STUDIO_RANGE.map((p) => p.name));
    for (const r of RECIPES) {
      expect(r.productUses.length).toBeGreaterThan(0);
      const inIngredients = new Set(r.ingredientGroups.flatMap((g) => g.items).flatMap((i) => (i.product ? [i.product] : [])));
      for (const u of r.productUses) {
        expect(range.has(u.product), `${r.slug}: ${u.product}`).toBe(true);
        expect(inIngredients.has(u.product), `${r.slug} lists ${u.product} as an ingredient`).toBe(true);
      }
    }
  });

  it("has full numbered instructions", () => {
    for (const r of RECIPES) expect(r.steps.length).toBeGreaterThanOrEqual(5);
  });

  it("links each recipe to a previous and next one", () => {
    expect(recipeNeighbours("garden-herb-salad")?.prev.slug).toBe("chilli-lime-slaw");
    expect(recipeNeighbours("chilli-lime-slaw")?.next.slug).toBe("garden-herb-salad");
    expect(getRecipe("nope")).toBeUndefined();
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
