import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, CakeSlice, Salad, Utensils } from "lucide-react";
import { Reveal } from "@/components/site/Reveal";
import { cn } from "@/lib/utils";
import herbs from "@/assets/hero-herbs.jpg";
import cook from "@/assets/hero-cook.jpg";
import oils from "@/assets/hero-oils.jpg";
import spices from "@/assets/hero-spices.jpg";
import table from "@/assets/spice-table.jpg";
import chili from "@/assets/company/flatlay-chili.webp";
import "./home-sections.css";

/**
 * PROTOTYPE: images are temporary placeholders. The five Starters & Salads tiles link to their own
 * recipe page (/recipes/<slug>, see src/lib/recipes.ts); the other categories still link to the
 * Recipes page until their recipes exist.
 * Three category tabs on top; the chosen tab shows its recipes in a row with left/right arrows
 * for the ones that do not fit. On hover a red overlay shows the name and Read More; on touch
 * screens that text is always visible and the whole image is the tap target.
 */
const TABS = [
  {
    id: "starters",
    label: "Starters & Salads",
    Icon: Salad,
    items: [
      { name: "Garden Herb Salad", slug: "garden-herb-salad", src: herbs },
      { name: "Spiced Chickpea Salad", slug: "spiced-chickpea-salad", src: spices },
      { name: "Ginger Citrus Starter", slug: "ginger-citrus-starter", src: table },
      { name: "Cinnamon Carrot Soup", slug: "cinnamon-carrot-soup", src: oils },
      { name: "Chilli Lime Slaw", slug: "chilli-lime-slaw", src: chili },
    ],
  },
  {
    id: "main",
    label: "Main Course",
    Icon: Utensils,
    items: [
      { name: "One-Pot Spiced Stew", src: cook },
      { name: "Turmeric Rice Bowl", src: spices },
      { name: "Garlic Herb Chicken", src: herbs },
      { name: "Slow-Simmered Beans", src: table },
      { name: "Pepper Soup Supper", src: chili },
    ],
  },
  {
    id: "desserts",
    label: "Desserts & Smoothies",
    Icon: CakeSlice,
    items: [
      { name: "Coconut Cinnamon Smoothie", src: oils },
      { name: "Ginger Mango Cooler", src: table },
      { name: "Spiced Baked Fruit", src: cook },
      { name: "Clove Pear Compote", src: spices },
      { name: "Anise Tea Cake", src: herbs },
    ],
  },
] as const;

/** Starters & Salads tiles open their own recipe page; tiles without a recipe yet go to /recipes. */
function RecipeLink({ slug, children, ...rest }: { slug: string | undefined; children: ReactNode; className?: string; "aria-label"?: string }) {
  return slug ? (
    <Link to="/recipes/$slug" params={{ slug }} {...rest}>{children}</Link>
  ) : (
    <Link to="/recipes" {...rest}>{children}</Link>
  );
}

export function RecipesPreview() {
  const [active, setActive] = useState<(typeof TABS)[number]["id"]>("starters");
  const tab = TABS.find((t) => t.id === active) ?? TABS[0];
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
          {tab.items.map((r) => (
            <article key={`${active}-${r.name}`} className="pp-recipe">
              <RecipeLink slug={"slug" in r ? r.slug : undefined} className="pp-recipe-link group" aria-label={`${r.name}: read more`}>
                <img src={r.src} alt="" width={1080} height={1350} loading="lazy" decoding="async" draggable={false} />
                <span className="pp-recipe-overlay">
                  <span className="pp-recipe-name font-display">{r.name}</span>
                  <span className="pp-recipe-more">
                    Read More <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </span>
              </RecipeLink>
            </article>
          ))}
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
