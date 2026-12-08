import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, CakeSlice, ImageIcon, Salad, Utensils, type LucideIcon } from "lucide-react";
import { Reveal } from "@/components/site/Reveal";
import { recipePhoto } from "@/lib/editorial-images";
import { RECIPE_CATEGORIES, recipesIn } from "@/lib/recipes";
import { cn } from "@/lib/utils";
import "./home-sections.css";

/**
 * Homepage recipe row. Three category tabs on top (Salads, Main Course, Smoothies & Desserts); the
 * chosen tab shows its recipes in a row with left/right arrows for the ones that do not fit. Every
 * tile opens its own recipe page (/recipes/<slug>, data in src/lib/recipes.ts). On hover a red
 * overlay shows the name and Read More; on touch screens that text is always visible and the whole
 * image is the tap target.
 *
 * Photographs come from src/assets/recipes/<slug>.webp. Until one is added the tile shows a
 * neutral placeholder with the recipe's name, never a stock or unrelated picture.
 */
const ICONS: Record<(typeof RECIPE_CATEGORIES)[number]["id"], LucideIcon> = {
  salads: Salad,
  main: Utensils,
  desserts: CakeSlice,
};

const TABS = RECIPE_CATEGORIES.map(({ id, label }) => ({ id, label, Icon: ICONS[id], items: recipesIn(label) }));

export function RecipesPreview() {
  const [active, setActive] = useState<(typeof TABS)[number]["id"]>("salads");
  const tab = TABS.find((t) => t.id === active) ?? TABS[0]!;
  const rail = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });

  const measure = useCallback(() => {
    const el = rail.current;
    if (!el) return;
    setEdge({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
  }, []);

  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    el.scrollTo({ left: 0 });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [active, measure]);

  const page = (dir: 1 | -1) => {
    const el = rail.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: reduce ? "auto" : "smooth" });
  };
  const hasMore = !(edge.start && edge.end);

  return (
    <section id="recipes" aria-labelledby="recipes-heading" className="container-page pt-24 sm:pt-32">
      <Reveal className="text-center">
        <h2 id="recipes-heading" className="type-section text-heading">Recipes</h2>
      </Reveal>

      <div role="tablist" aria-label="Recipe categories" className="pp-recipe-tabs mt-8">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`recipe-tab-${id}`}
            aria-selected={active === id}
            aria-controls="recipe-panel"
            className="pp-recipe-tab"
            onClick={() => setActive(id)}
          >
            <Icon aria-hidden="true" strokeWidth={1.25} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="pp-recipe-stage mt-10">
        <button type="button" className={cn("pp-recipe-arrow pp-recipe-arrow-prev", !hasMore && "hidden")} aria-label="Previous recipes" disabled={edge.start} onClick={() => page(-1)}>
          <ArrowLeft aria-hidden="true" />
        </button>
        <div ref={rail} id="recipe-panel" role="tabpanel" aria-labelledby={`recipe-tab-${active}`} className="pp-recipes-row" onScroll={measure}>
          {tab.items.map((r) => {
            const src = recipePhoto(r.photo);
            return (
              <article key={`${active}-${r.slug}`} className="pp-recipe">
                <Link to="/recipes/$slug" params={{ slug: r.slug }} className="pp-recipe-link group" aria-label={`${r.title}: read more`}>
                  {src ? (
                    <img src={src} alt="" width={1080} height={1350} loading="lazy" decoding="async" draggable={false} />
                  ) : (
                    <span className="pp-recipe-placeholder" aria-hidden="true">
                      <ImageIcon strokeWidth={1.25} />
                      <span className="font-display">{r.title}</span>
                    </span>
                  )}
                  <span className="pp-recipe-overlay">
                    <span className="pp-recipe-name font-display">{r.title}</span>
                    <span className="pp-recipe-more">
                      Read More <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </span>
                </Link>
              </article>
            );
          })}
        </div>
        <button type="button" className={cn("pp-recipe-arrow pp-recipe-arrow-next", !hasMore && "hidden")} aria-label="Next recipes" disabled={edge.end} onClick={() => page(1)}>
          <ArrowRight aria-hidden="true" />
        </button>
      </div>

      <div className="mt-10 text-center">
        <Link to="/recipes" className="pp-textlink">
          View all recipes <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
