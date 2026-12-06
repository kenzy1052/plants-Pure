import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { PRIMARY_NAV } from "@/components/site/nav/nav-items";
import { routeTree } from "@/routeTree.gen";

describe("Primary navigation", () => {
  it("no longer lists Shop (it lives in the fixed Shop now button)", () => {
    expect(PRIMARY_NAV.map((i) => i.to)).not.toContain("/shop");
  });

  it("lists Recipes, News & Events and Operations", () => {
    const labels = PRIMARY_NAV.map((i) => i.label);
    expect(labels).toEqual(expect.arrayContaining(["Recipes", "News & Events", "Operations"]));
  });

  it("points every destination at a real page", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    for (const item of PRIMARY_NAV) {
      expect(router.matchRoutes(item.to).at(-1)?.routeId, item.to).not.toBe(rootRouteId);
    }
  });
});
