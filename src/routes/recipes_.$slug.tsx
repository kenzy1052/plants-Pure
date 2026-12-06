import { createFileRoute, notFound } from "@tanstack/react-router";
import { RecipeDetail } from "@/components/site/RecipeDetail";
import { getRecipe } from "@/lib/recipes";

// "recipes_" keeps this route out of /recipes (a placeholder page with no <Outlet />), so the
// URL is /recipes/<slug>.
export const Route = createFileRoute("/recipes_/$slug")({
  loader: ({ params }) => {
    const recipe = getRecipe(params.slug);
    if (!recipe) throw notFound();
    return { recipe };
  },
  head: ({ loaderData, params }) => {
    const r = loaderData?.recipe;
    if (!r) {
      return {
        meta: [
          { title: "Recipe not found | Plants & Pure" },
          { name: "description", content: "This Plants & Pure recipe could not be found." },
        ],
      };
    }
    const desc = r.intro.length > 155 ? `${r.intro.slice(0, 152).trimEnd()}…` : r.intro;
    return {
      meta: [
        { title: `${r.title} | Plants & Pure recipes` },
        { name: "description", content: desc },
        { property: "og:title", content: `${r.title} — Plants & Pure` },
        { property: "og:description", content: desc },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary" },
      ],
      links: [{ rel: "canonical", href: `https://www.plantsandpure.com/recipes/${params.slug}` }],
    };
  },
  component: Page,
});

function Page() {
  const { recipe } = Route.useLoaderData();
  return <RecipeDetail recipe={recipe} />;
}
