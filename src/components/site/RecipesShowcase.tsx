import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Clock, Gauge, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RECIPES, type Recipe } from "@/lib/recipes";
import { cn } from "@/lib/utils";

/** Shows the owner's photo from public/images/recipes; if the file is not there yet, a labelled placeholder (never a substitute picture). */
function RecipeImage({ recipe, className, priority }: { recipe: Recipe; className?: string; priority?: boolean }) {
  const [missing, setMissing] = useState(false);
  return (
    <div className={cn("relative overflow-hidden bg-surface-subtle", className)}>
      {missing ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-4 text-center">
          <span className="type-label text-muted-foreground">Photo coming</span>
          <span className="type-meta break-all">{recipe.image}</span>
        </div>
      ) : (
        <img
          src={recipe.image}
          alt={recipe.imageAlt}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setMissing(true)}
        />
      )}
    </div>
  );
}

function Meta({ recipe }: { recipe: Recipe }) {
  return (
    <ul className="type-small flex flex-wrap gap-x-5 gap-y-2 text-muted-foreground">
      <li className="inline-flex items-center gap-2"><Clock className="h-4 w-4 text-brand" aria-hidden="true" /> Prep {recipe.prepTime}</li>
      <li className="inline-flex items-center gap-2"><Gauge className="h-4 w-4 text-brand" aria-hidden="true" /> {recipe.difficulty}</li>
    </ul>
  );
}

function RecipeCard({ recipe }: { recipe: Recipe }) {
  return (
    <article className="flex flex-col">
      <Link to="/recipes" search={{ recipe: recipe.slug }} aria-label={`View recipe: ${recipe.name}`} tabIndex={-1} className="block">
        <RecipeImage recipe={recipe} className="aspect-[4/3]" />
      </Link>
      <h3 className="type-sub mt-5 text-heading">{recipe.name}</h3>
      <p className="type-body mt-2 text-muted-foreground">{recipe.summary}</p>
      <div className="mt-4"><Meta recipe={recipe} /></div>
      <div className="mt-6">
        <Button asChild variant="outline">
          <Link to="/recipes" search={{ recipe: recipe.slug }}>View Recipe <ArrowRight aria-hidden="true" /></Link>
        </Button>
      </div>
    </article>
  );
}

export function RecipesList() {
  return (
    <section className="container-page pb-20 pt-32 sm:pb-28 sm:pt-40">
      <p className="type-label text-brand">Plants &amp; Pure</p>
      <h1 className="type-page mt-4 text-heading">Recipes</h1>
      <p className="type-lead mt-5 max-w-2xl text-muted-foreground">Simple, fresh dishes made with Plants &amp; Pure spices and seasonings.</p>

      <h2 className="type-section mt-14 border-b border-border pb-4 text-heading sm:mt-20">Salads &amp; Starters</h2>
      <div className="mt-10 grid gap-x-8 gap-y-14 sm:grid-cols-2 xl:grid-cols-4">
        {RECIPES.map((r) => <RecipeCard key={r.slug} recipe={r} />)}
      </div>
    </section>
  );
}

export function RecipeDetail({ recipe }: { recipe: Recipe }) {
  const idx = RECIPES.findIndex((r) => r.slug === recipe.slug);
  const next = RECIPES[(idx + 1) % RECIPES.length]!;
  return (
    <article className="container-page pb-20 pt-32 sm:pb-28 sm:pt-40">
      <Link to="/recipes" search={{ recipe: undefined }} className="type-small inline-flex items-center gap-2 font-semibold text-brand hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All recipes
      </Link>

      <div className="mt-8 grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
        <RecipeImage recipe={recipe} priority className="aspect-[4/3]" />
        <div>
          <p className="type-label text-brand">{recipe.category}</p>
          <h1 className="type-page mt-3 text-heading">{recipe.name}</h1>
          <p className="type-lead mt-4 text-muted-foreground">{recipe.summary}</p>
          <dl className="type-small mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-border py-5 sm:grid-cols-4">
            <div><dt className="type-label text-muted-foreground">Prep</dt><dd className="mt-1 font-semibold">{recipe.prepTime}</dd></div>
            <div><dt className="type-label text-muted-foreground">Cooking</dt><dd className="mt-1 font-semibold">{recipe.cookTime}</dd></div>
            <div><dt className="type-label text-muted-foreground">Difficulty</dt><dd className="mt-1 font-semibold">{recipe.difficulty}</dd></div>
            <div><dt className="type-label text-muted-foreground">Makes</dt><dd className="mt-1 inline-flex items-center gap-1.5 font-semibold"><Users className="h-4 w-4" aria-hidden="true" />{recipe.serves.replace("Serves ", "")}</dd></div>
          </dl>
        </div>
      </div>

      <div className="mt-14 grid gap-12 lg:grid-cols-[2fr_3fr] lg:gap-16">
        <div className="space-y-10">
          <section aria-labelledby="ingredients-h">
            <h2 id="ingredients-h" className="type-sub text-heading">Ingredients</h2>
            {recipe.ingredients.map((g) => (
              <div key={g.title} className="mt-5">
                <h3 className="type-small font-semibold text-heading">{g.title}</h3>
                <ul className="type-body mt-2 divide-y divide-border border-y border-border">
                  {g.items.map((i) => (
                    <li key={i.item} className="flex items-baseline justify-between gap-4 py-2.5">
                      <span className={i.pp ? "font-semibold text-heading" : "text-muted-foreground"}>{i.item}</span>
                      {i.pp && <span className="type-label shrink-0 bg-brand px-2 py-1 text-brand-foreground">P&amp;P</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>

          <section aria-labelledby="spices-h" className="bg-surface-subtle p-6">
            <h2 id="spices-h" className="type-sub text-heading">Plants &amp; Pure spices used</h2>
            <ul className="mt-4 space-y-4">
              {recipe.spices.map((s) => (
                <li key={s.name}>
                  <p className="type-body font-semibold text-brand">{s.name}</p>
                  <p className="type-small mt-1 text-muted-foreground">{s.role}</p>
                </li>
              ))}
            </ul>
            <Button asChild variant="pepper" className="mt-6">
              <Link to="/shop">Shop spices <ArrowRight aria-hidden="true" /></Link>
            </Button>
          </section>
        </div>

        <div className="space-y-10">
          <section aria-labelledby="method-h">
            <h2 id="method-h" className="type-sub text-heading">Preparation</h2>
            <ol className="mt-5 space-y-5">
              {recipe.method.map((step, i) => (
                <li key={step} className="flex gap-4">
                  <span aria-hidden="true" className="type-small flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brand font-semibold text-brand">{i + 1}</span>
                  <p className="type-body text-muted-foreground">{step}</p>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="serving-h">
            <h2 id="serving-h" className="type-sub text-heading">Serving suggestions</h2>
            <ul className="type-body mt-4 space-y-2 text-muted-foreground">
              {recipe.serving.map((s) => (
                <li key={s} className="flex gap-3">
                  <span aria-hidden="true" className="mt-[0.7em] h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <div className="mt-16 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-8">
        <Button asChild variant="outline"><Link to="/recipes" search={{ recipe: undefined }}><ArrowLeft aria-hidden="true" /> All recipes</Link></Button>
        <Button asChild variant="outline"><Link to="/recipes" search={{ recipe: next.slug }}>Next: {next.name} <ArrowRight aria-hidden="true" /></Link></Button>
      </div>
    </article>
  );
}
