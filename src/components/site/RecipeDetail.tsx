import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Clock, Flame, Snowflake, Users, type LucideIcon } from "lucide-react";
import { Reveal } from "@/components/site/Reveal";
import { PhotoSlot } from "@/components/site/PhotoSlot";
import { STUDIO_RANGE } from "@/assets/company";
import { recipePhoto } from "@/lib/editorial-images";
import { ingredientLabel, productName, recipeNeighbours, recipesIn, type Recipe } from "@/lib/recipes";
import "./home-sections.css";
import "./recipe-detail.css";

function Meta({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-brand" strokeWidth={1.5} aria-hidden="true" />
      <div>
        <dt className="type-label text-muted-foreground">{label}</dt>
        <dd className="type-small mt-1 font-semibold text-heading">{value}</dd>
      </div>
    </div>
  );
}

export function RecipeDetail({ recipe }: { recipe: Recipe }) {
  const neighbours = recipeNeighbours(recipe.slug);
  const siblings = recipesIn(recipe.category);
  const products = recipe.productUses.map((u) => ({ ...u, range: STUDIO_RANGE.find((p) => p.name === u.product) }));

  return (
    <article>
      {/* Hero */}
      <header className="container-page pt-28 sm:pt-36">
        <Link to="/recipes" className="type-small inline-flex items-center gap-2 text-muted-foreground hover:text-brand">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Recipes
        </Link>
        <p className="type-label mt-8 text-brand">{recipe.category}</p>
        <h1 className="type-page mt-3 max-w-4xl text-heading">{recipe.title}</h1>
        <p className="type-lead mt-5 max-w-2xl text-muted-foreground">{recipe.intro}</p>

        <dl className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(12rem,1fr))] gap-x-8 gap-y-5 border-y border-border py-6">
          <Meta icon={Clock} label="Preparation" value={recipe.prepTime} />
          {recipe.cookTime && <Meta icon={Flame} label="Cooking" value={recipe.cookTime} />}
          {recipe.chillTime && <Meta icon={Snowflake} label="Chilling" value={recipe.chillTime} />}
          {recipe.serves && <Meta icon={Users} label="Servings" value={recipe.serves} />}
        </dl>
      </header>

      {/* Photograph beside the ingredients */}
      <div className="container-page mt-10 grid gap-10 sm:mt-12 lg:grid-cols-2 lg:gap-16">
        <PhotoSlot
          src={recipePhoto(recipe.photo)}
          alt={`${recipe.title}, served`}
          filename={recipe.photo}
          priority
          width={1600}
          height={1000}
          className="aspect-[4/3] w-full lg:aspect-auto lg:h-full lg:min-h-[30rem]"
        />

        <Reveal as="section" aria-labelledby="ingredients-heading" className="lg:py-2">
          <h2 id="ingredients-heading" className="type-section text-heading">Ingredients</h2>

          {recipe.callouts && recipe.callouts.length > 0 && (
            <div className="mt-5 space-y-4">
              {recipe.callouts.map((c) => (
                <aside key={c.title} className="border-l-2 border-brand bg-surface-subtle p-5">
                  <h3 className="type-label text-brand">{c.title}</h3>
                  <p className="type-small mt-2 text-heading">{c.body}</p>
                </aside>
              ))}
            </div>
          )}

          <p className="type-small mt-5 text-muted-foreground">
            <span className="pp-rd-product" aria-hidden="true" />Plants &amp; Pure products are marked with a red dot.
          </p>
          {recipe.ingredientGroups.map((g, gi) => (
            <div key={g.heading ?? gi} className="mt-7">
              {g.heading && <h3 className="type-label text-brand">{g.heading}</h3>}
              {g.note && <p className="type-small mt-1 text-muted-foreground">{g.note}</p>}
              <dl className="mt-2 border-t border-border">
                {g.items.map((it, ii) => (
                  <div key={ii} className="pp-rd-ing">
                    <dt>{it.qty}</dt>
                    <dd className="type-body">
                      {it.product && <span className="pp-rd-product" aria-label="Plants & Pure product" role="img" />}
                      <span className={it.product ? "font-semibold text-heading" : undefined}>{ingredientLabel(it)}</span>
                      {it.note && <span className="text-muted-foreground">, {it.note}</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </Reveal>
      </div>

      {/* Preparation: numbered steps */}
      <div className="container-page section-space grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-20">
        <Reveal as="section" aria-labelledby="method-heading" className="lg:sticky lg:top-28 lg:self-start">
          <h2 id="method-heading" className="type-section text-heading">Preparation</h2>
          {recipe.serving && (
            <div className="mt-8 bg-surface-subtle p-6 sm:p-8">
              <h3 className="type-label text-brand">To serve</h3>
              <p className="type-body mt-3 text-heading">{recipe.serving}</p>
            </div>
          )}
        </Reveal>

        <Reveal delay={80}>
          <ol className="pp-rd-steps" aria-labelledby="method-heading">
            {recipe.steps.map((s, i) => (
              <li key={i} className="pp-rd-step">
                <span className="pp-rd-step-no font-display" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                <p className="type-body text-heading">{s}</p>
              </li>
            ))}
          </ol>
        </Reveal>
      </div>

      {/* Plants & Pure ingredients */}
      <section aria-labelledby="products-heading" className="border-y border-border bg-surface-subtle">
        <div className="container-page section-space">
          <Reveal>
            <p className="type-label text-brand">In this recipe</p>
            <h2 id="products-heading" className="type-section mt-2 text-heading">Plants &amp; Pure ingredients</h2>
            <p className="type-lead mt-3 max-w-2xl text-muted-foreground">The products used in this recipe, and what each one does for the dish.</p>
          </Reveal>
          <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {products.map(({ product, use, range }) => (
              <li key={product} className="flex flex-col bg-surface">
                {range && (
                  <div className="aspect-square overflow-hidden bg-night">
                    <img src={range.src} alt={productName(product)} width={600} height={600} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                  </div>
                )}
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="font-display text-xl text-heading">{productName(product)}</h3>
                  {range && <p className="type-meta mt-1 text-muted-foreground">{range.packCategory} · {range.packWeight}</p>}
                  <p className="type-small mt-3 text-muted-foreground">{use}</p>
                  {range && (
                    <Link to="/shop" search={{ q: range.search }} className="pp-textlink type-small mt-4 self-start">
                      Find in the shop <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* More from the collection */}
      <section aria-labelledby="more-heading" className="container-page section-space">
        <div className="pp-rd-rule" aria-hidden="true"><span className="font-display text-2xl">&#10022;</span></div>
        <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="type-label text-brand">{recipe.category}</p>
            <h2 id="more-heading" className="type-section mt-2 text-heading">More from this collection</h2>
          </div>
          <Link to="/recipes" className="pp-textlink type-small">
            All recipes <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {neighbours && (
          <div className={`pp-rd-nav mt-8 grid gap-4 ${neighbours.prev.slug === neighbours.next.slug ? "" : "sm:grid-cols-2"}`}>
            {neighbours.prev.slug !== neighbours.next.slug && (
              <Link to="/recipes/$slug" params={{ slug: neighbours.prev.slug }} className="flex flex-col gap-2 border border-border p-6">
                <span className="type-label inline-flex items-center gap-2 text-muted-foreground"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Previous</span>
                <span className="font-display text-2xl text-heading">{neighbours.prev.title}</span>
              </Link>
            )}
            <Link to="/recipes/$slug" params={{ slug: neighbours.next.slug }} className="flex flex-col gap-2 border border-border p-6 sm:items-end sm:text-right">
              <span className="type-label inline-flex items-center gap-2 text-muted-foreground">Next <ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
              <span className="font-display text-2xl text-heading">{neighbours.next.title}</span>
            </Link>
          </div>
        )}

        <nav aria-label={`All ${recipe.category} recipes`} className="pp-rd-index mt-8">
          <ol className="grid gap-x-10 border-t border-border sm:grid-cols-2">
            {siblings.map((r, i) => {
              const current = r.slug === recipe.slug;
              return (
                <li key={r.slug} className="border-b border-border">
                  <Link
                    to="/recipes/$slug"
                    params={{ slug: r.slug }}
                    aria-current={current ? "page" : undefined}
                    className={`flex items-baseline gap-4 py-4 ${current ? "text-brand" : "text-heading hover:text-brand"}`}
                  >
                    <span className="font-display w-8 text-lg text-muted-foreground" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                    <span className="font-display text-xl">{r.title}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </nav>
      </section>
    </article>
  );
}
