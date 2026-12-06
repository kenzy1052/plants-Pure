import { createFileRoute } from "@tanstack/react-router";
import { RecipesCollection } from "@/components/site/RecipesCollection";

export const Route = createFileRoute("/recipes")({
  head: () => ({
    meta: [
      { title: "Recipes | Plants & Pure — Quality spices, herbs and oils" },
      { name: "description", content: "Recipes made with Plants & Pure spices, herbs and oils: starters and salads, main courses, and desserts and smoothies." },
      { property: "og:title", content: "Recipes — Plants & Pure" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://www.plantsandpure.com/recipes" }],
  }),
  component: Page,
});

function Page() {
  return (
    <>
      <section className="container-page pb-12 pt-32 sm:pb-16 sm:pt-40">
        <p className="type-label text-brand">Plants &amp; Pure</p>
        <h1 className="type-page mt-4 text-heading">Recipes.</h1>
        <p className="type-lead mt-5 max-w-2xl text-muted-foreground">
          Dishes made with our spices, herbs and oils. Choose a category, then open a recipe for the full ingredients and method.
        </p>
      </section>
      <RecipesCollection />
    </>
  );
}
