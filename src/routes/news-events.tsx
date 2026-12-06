import { createFileRoute } from "@tanstack/react-router";
import { NewsEvents } from "@/components/site/NewsEvents";

export const Route = createFileRoute("/news-events")({
  head: () => ({
    meta: [
      { title: "News & Events | Plants & Pure — Quality spices, herbs and oils" },
      { name: "description", content: "The latest from Plants & Pure: Christmas hampers are here, and something new is coming to our collection." },
      { property: "og:title", content: "News & Events — Plants & Pure" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://www.plantsandpure.com/news-events" }],
  }),
  component: Page,
});

function Page() {
  return (
    <>
      <section className="container-page pb-12 pt-32 sm:pb-16 sm:pt-40">
        <p className="type-label text-brand">Plants &amp; Pure</p>
        <h1 className="type-page mt-4 text-heading">News &amp; Events.</h1>
        <p className="type-lead mt-5 max-w-2xl text-muted-foreground">
          What is new at Plants &amp; Pure, and what is on its way.
        </p>
      </section>
      <NewsEvents />
    </>
  );
}
