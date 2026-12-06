import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

/**
 * Placeholder body for pages whose design is still being worked on. It keeps the route live
 * (so navigation works) with a plain, honest message until the real page replaces it.
 */
export function ComingSoon({ kicker, title }: { kicker: string; title: string }) {
  return (
    <section className="container-page flex min-h-[80vh] flex-col justify-center pb-24 pt-32 sm:pt-40">
      <p className="type-label text-brand">{kicker}</p>
      <h1 className="type-page mt-4 text-heading">{title}</h1>
      <p className="type-lead mt-5 max-w-xl text-muted-foreground">Page design in progress. Coming soon.</p>
      <div className="mt-8">
        <Button asChild variant="outline" size="lg">
          <Link to="/">Back to home</Link>
        </Button>
      </div>
    </section>
  );
}
