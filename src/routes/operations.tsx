import { createFileRoute } from "@tanstack/react-router";
import { OperationsStages } from "@/components/site/OperationsStages";

export const Route = createFileRoute("/operations")({
  head: () => ({
    meta: [
      { title: "Operations | Plants & Pure — Quality spices, herbs and oils" },
      { name: "description", content: "How Plants & Pure sources, cleans, processes and distributes its spices, herbs and oils in Accra, Ghana, and our approval by Ghana's Food and Drugs Authority (FDA)." },
      { property: "og:title", content: "Operations — Plants & Pure" },
      { property: "og:description", content: "From careful sourcing to FDA-approved products: how we work." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://www.plantsandpure.com/operations" }],
  }),
  component: Page,
});

function Page() {
  return (
    <>
      <section className="container-page pb-12 pt-32 sm:pb-16 sm:pt-40">
        <p className="type-label text-brand">Plants &amp; Pure</p>
        <h1 className="type-page mt-4 text-heading">Operations.</h1>
        <p className="type-lead mt-5 max-w-2xl text-muted-foreground">
          How we source, prepare, process and distribute our products, and the approval that stands behind them.
        </p>
      </section>
      <OperationsStages />
    </>
  );
}
