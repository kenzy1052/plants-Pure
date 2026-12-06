import { useRef, useState, type KeyboardEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, CakeSlice, Clock, Salad, Utensils, type LucideIcon } from "lucide-react";
import { recipePhoto } from "@/lib/editorial-images";
import { STARTERS_AND_SALADS, formatMinutes, totalMinutes, type Recipe } from "@/lib/recipes";
import herbs from "@/assets/hero-herbs.jpg";
import oils from "@/assets/hero-oils.jpg";
import spices from "@/assets/hero-spices.jpg";
import table from "@/assets/spice-table.jpg";
import chili from "@/assets/company/flatlay-chili.webp";
import "./home-sections.css";
import "./recipes-collection.css";

/**
 * Recipes collection page. Same three-category tabs as the homepage (home-sections.css), but the
 * recipes of the chosen category sit in a responsive grid instead of a scrolling row, so there are
 * no arrows. Each card opens its own page at /recipes/<slug>.
 *
 * Only Starters & Salads has recipes so far; the other categories show a short note until theirs
 * are written. No recipes are invented for them.
 */
type Category = { id: string; label: string; Icon: LucideIcon; recipes: Recipe[] };

const CATEGORIES: Category[] = [
  { id: "starters", label: "Starters & Salads", Icon: Salad, recipes: STARTERS_AND_SALADS },
  { id: "main", label: "Main Courses", Icon: Utensils, recipes: [] },
  { id: "desserts", label: "Desserts & Smoothies", Icon: CakeSlice, recipes: [] },
];

/**
 * Until the company's own photograph (src/assets/recipes/<slug>.webp) is added, each card shows
 * the same temporary image its tile uses on the homepage, so the two stay consistent.
 */
const TEMPORARY_IMAGE: Record<string, string> = {
  "garden-herb-salad": herbs,
  "spiced-chickpea-salad": spices,
  "ginger-citrus-starter": table,
  "cinnamon-carrot-soup": oils,
  "chilli-lime-slaw": chili,
};

function RecipeCard({ recipe }: { recipe: Recipe }) {
  const src = recipePhoto(recipe.photo) ?? TEMPORARY_IMAGE[recipe.slug];
  return (
    <li>
      <Link
        to="/recipes/$slug"
        params={{ slug: recipe.slug }}
        className="pp-rc-card"
        aria-label={`${recipe.title}: show more`}
      >
        <span className="pp-rc-media">
          {src && <img src={src} alt="" width={1200} height={900} loading="lazy" decoding="async" draggable={false} />}
          <span className="pp-rc-overlay">
            <span className="pp-rc-more">
              Show More <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </span>
        </span>
        <span className="pp-rc-title font-display">{recipe.title}</span>
        <span className="pp-rc-meta type-meta">
          <Clock className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          {formatMinutes(totalMinutes(recipe))}
        </span>
      </Link>
    </li>
  );
}

export function RecipesCollection() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const category = CATEGORIES[active] ?? CATEGORIES[0]!;

  const select = (i: number, focus = false) => {
    setActive(i);
    const el = tabs.current[i];
    if (!el) return;
    if (focus) el.focus({ preventScroll: true });
    el.scrollIntoView?.({ block: "nearest", inline: "center", behavior: "smooth" });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const last = CATEGORIES.length - 1;
    let next: number | null = null;
    if (e.key === "ArrowRight") next = active === last ? 0 : active + 1;
    else if (e.key === "ArrowLeft") next = active === 0 ? last : active - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    if (next === null) return;
    e.preventDefault();
    select(next, true);
  };

  return (
    <section aria-label="Recipe collection" className="container-page pb-24 sm:pb-32">
      <div role="tablist" aria-label="Recipe categories" className="pp-recipe-tabs pp-rc-tabs" onKeyDown={onKeyDown}>
        {CATEGORIES.map(({ id, label, Icon }, i) => (
          <button
            key={id}
            ref={(el) => { tabs.current[i] = el; }}
            type="button"
            role="tab"
            id={`rc-tab-${id}`}
            aria-selected={active === i}
            aria-controls="rc-panel"
            tabIndex={active === i ? 0 : -1}
            className="pp-recipe-tab"
            onClick={() => select(i)}
          >
            <Icon aria-hidden="true" strokeWidth={1.25} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div id="rc-panel" role="tabpanel" aria-labelledby={`rc-tab-${category.id}`} className="mt-12 sm:mt-16">
        {category.recipes.length > 0 ? (
          <ul key={category.id} className="pp-rc-grid" aria-label={category.label}>
            {category.recipes.map((r) => (
              <RecipeCard key={r.slug} recipe={r} />
            ))}
          </ul>
        ) : (
          <div key={category.id} className="pp-rc-empty">
            <p className="font-display text-2xl text-heading">{category.label}</p>
            <p className="type-body mt-3 text-muted-foreground">
              Our {category.label.toLowerCase()} recipes are still being written. In the meantime, our Starters &amp; Salads are ready to cook.
            </p>
            <button type="button" className="pp-textlink mt-5" onClick={() => select(0, true)}>
              See Starters &amp; Salads <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
