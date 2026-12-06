import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Clock, Flame, Users } from "lucide-react";
import { Reveal } from "@/components/site/Reveal";
import { PhotoSlot } from "@/components/site/PhotoSlot";
import { STUDIO_RANGE } from "@/assets/company";
import { recipePhoto } from "@/lib/editorial-images";
import { STARTERS_AND_SALADS, formatMinutes, recipeNeighbours, totalMinutes, type Recipe } from "@/lib/recipes";
import "./home-sections.css";
import "./recipe-detail.css";

function Meta({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string }) {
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

        <dl className="mt-8 grid gap-x-8 gap-y-5 border-y border-border py-6 sm:grid-cols-2 lg:grid-cols-4">
          <Meta icon={Clock} label="Preparation" value={formatMinutes(recipe.prepMinutes)} />
          <Meta icon={Flame} label="Cooking" value={recipe.cookMinutes > 0 ? formatMinutes(recipe.cookMinutes) : "No cooking"} />
          <Meta icon={Clock} label={recipe.restMinutes ? `Total, incl. ${formatMinutes(recipe.restMinutes)} resting` : "Total time"} value={formatMinutes(totalMinutes(recipe))} />
          <Meta icon={Users} label="Servings" value={recipe.serves} />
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
          <p className="type-small mt-2 text-muted-foreground">
            <span className="pp-rd-product" aria-hidden="true" />Plants &amp; Pure products are marked with a red dot.
          </p>
          {recipe.ingredientGroups.map((g, gi) => (
            <div key={g.heading ?? gi} className="mt-7">
              {g.heading && <h3 className="type-label text-brand">{g.heading}</h3>}
              <dl className="mt-2 border-t border-border">
                {g.items.map((it) => (
                  <div key={it.item} className="pp-rd-ing">
                    <dt>{it.qty}</dt>
                    <dd className="type-body">
                      {it.product && <span className="pp-rd-product" aria-label="Plants & Pure product" role="img" />}
                      <span className={it.product ? "font-semibold text-heading" : undefined}>{it.item}</span>
                      {it.note && <span className="text-muted-foreground">, {it.note}</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </Reveal>
      </div>

      {/* Method: plain headings that name each activity, no stage numbers */}
      <div className="container-page section-space grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-20">
        <Reveal as="section" aria-labelledby="method-heading" className="lg:sticky lg:top-28 lg:self-start">
          <h2 id="method-heading" className="type-section text-heading">Method</h2>
          <div className="mt-8 bg-surface-subtle p-6 sm:p-8">
            <h3 className="type-label text-brand">To serve</h3>
            <p className="type-body mt-3 text-heading">{recipe.serving}</p>
          </div>
        </Reveal>

        <Reveal delay={80}>
          <ol className="pp-rd-steps" aria-labelledby="method-heading">
            {recipe.steps.map((s) => (
              <li key={s.title} className="pp-rd-step">
                <h3 className="type-sub text-heading">{s.title}</h3>
                <p className="type-body mt-2 text-muted-foreground">{s.body}</p>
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
                    <img src={range.src} alt={`Plants & Pure ${range.name}`} width={600} height={600} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                  </div>
                )}
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="font-display text-xl text-heading">{range?.name ?? product}</h3>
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
            <p className="type-label text-brand">Starters &amp; Salads</p>
            <h2 id="more-heading" className="type-section mt-2 text-heading">More from this collection</h2>
          </div>
          <Link to="/recipes" className="pp-textlink type-small">
            All Starters &amp; Salads <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {neighbours && (
          <div className="pp-rd-nav mt-8 grid gap-4 sm:grid-cols-2">
            <Link to="/recipes/$slug" params={{ slug: neighbours.prev.slug }} className="flex flex-col gap-2 border border-border p-6">
              <span className="type-label inline-flex items-center gap-2 text-muted-foreground"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Previous</span>
              <span className="font-display text-2xl text-heading">{neighbours.prev.title}</span>
            </Link>
            <Link to="/recipes/$slug" params={{ slug: neighbours.next.slug }} className="flex flex-col gap-2 border border-border p-6 sm:items-end sm:text-right">
              <span className="type-label inline-flex items-center gap-2 text-muted-foreground">Next <ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
              <span className="font-display text-2xl text-heading">{neighbours.next.title}</span>
            </Link>
          </div>
        )}

        <nav aria-label="All Starters & Salads recipes" className="pp-rd-index mt-8">
          <ol className="grid gap-x-10 border-t border-border sm:grid-cols-2">
            {STARTERS_AND_SALADS.map((r, i) => {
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
