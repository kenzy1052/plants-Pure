import { useCallback, useEffect, useState, type CSSProperties, type TouchEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Shuffle } from "lucide-react";
import { Reveal } from "@/components/site/Reveal";
import { recipePhoto } from "@/lib/editorial-images";
import { recipesIn, type RecipeCategory } from "@/lib/recipes";
import "./recipes-table.css";

/**
 * Homepage "full meal": one main, one salad and one smoothie/dessert side by side.
 * Each tile browses its own course (arrows or swipe). Until someone touches the section,
 * one tile at a time moves on to its next dish.
 */
const COURSES: { id: "main" | "salads" | "desserts"; label: RecipeCategory; colour: string }[] = [
  { id: "main", label: "Main Course", colour: "#BC0203" },
  { id: "salads", label: "Salads", colour: "#2E6B30" },
  { id: "desserts", label: "Smoothies & Desserts", colour: "#6E2F73" },
];
const DISHES = COURSES.map((c) => recipesIn(c.label));
const wrap = (i: number, n: number) => ((i % n) + n) % n;

export function RecipesPreview() {
  const [at, setAt] = useState([0, 0, 0]);
  const [touched, setTouched] = useState(false);

  const move = useCallback((slot: number, by: number) => {
    setAt((a) => a.map((v, i) => (i === slot ? wrap(v + by, DISHES[i]!.length) : v)));
  }, []);

  useEffect(() => {
    if (touched || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let turn = 0;
    const t = window.setInterval(() => move(turn++ % COURSES.length, 1), 3500);
    return () => window.clearInterval(t);
  }, [touched, move]);

  const choose = (slot: number, by: number) => {
    setTouched(true);
    move(slot, by);
  };

  let startX = 0;
  const swipe = (slot: number) => ({
    onTouchStart: (e: TouchEvent) => {
      setTouched(true);
      startX = e.touches[0]!.clientX;
    },
    onTouchEnd: (e: TouchEvent) => {
      const dx = e.changedTouches[0]!.clientX - startX;
      if (Math.abs(dx) > 40) move(slot, dx < 0 ? 1 : -1);
    },
  });

  return (
    <section id="recipes" aria-labelledby="recipes-heading" className="container-page pt-24 sm:pt-32">
      <Reveal className="text-center">
        <h2 id="recipes-heading" className="type-section text-heading">What's on the table today?</h2>
      </Reveal>

      <div className="pp-table mt-10" onPointerDown={() => setTouched(true)} onMouseEnter={() => setTouched(true)} onFocusCapture={() => setTouched(true)}>
        {COURSES.map((course, slot) => {
          const list = DISHES[slot]!;
          const dish = list[at[slot]!]!;
          return (
            <article key={course.id} className="pp-course" style={{ "--course": course.colour } as CSSProperties}>
              <div className="pp-course-frame" {...swipe(slot)}>
                <Link to="/recipes/$slug" params={{ slug: dish.slug }} className="pp-course-link" aria-label={`${dish.title}: read the recipe`}>
                  {list.map((r, i) => {
                    const src = recipePhoto(r.photo);
                    return (
                      <span key={r.slug} className="pp-course-slide" data-on={i === at[slot]} aria-hidden="true">
                        {src && <img src={src} alt="" loading="lazy" decoding="async" draggable={false} />}
                      </span>
                    );
                  })}
                  <span className="pp-course-text">
                    <span className="pp-course-label">{course.label}</span>
                    <span className="pp-course-title font-display">{dish.title}</span>
                  </span>
                </Link>
                {list.length > 1 && (
                  <>
                    <button type="button" className="pp-course-arrow pp-course-prev" aria-label={`Previous ${course.label} dish`} onClick={() => choose(slot, -1)}>
                      <ArrowLeft aria-hidden="true" />
                    </button>
                    <button type="button" className="pp-course-arrow pp-course-next" aria-label={`Next ${course.label} dish`} onClick={() => choose(slot, 1)}>
                      <ArrowRight aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
              <Link to="/recipes" hash={course.id} className="pp-course-all type-small link-line">
                See all <span className="sr-only">{course.label}</span>
              </Link>
            </article>
          );
        })}
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-center gap-6">
        <button
          type="button"
          className="pp-textlink"
          onClick={() => {
            setTouched(true);
            COURSES.forEach((_, slot) => move(slot, 1 + Math.floor(Math.random() * Math.max(1, DISHES[slot]!.length - 1))));
          }}
        >
          <Shuffle className="h-4 w-4" aria-hidden="true" /> Surprise me
        </button>
        <Link to="/recipes" className="pp-textlink">
          View all recipes <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
