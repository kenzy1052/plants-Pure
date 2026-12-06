import { useCallback, useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { ArrowLeft, ArrowRight, ExternalLink, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/site/Reveal";
import { cerealsTeaserPoster, cerealsTeaserVideo } from "@/lib/news-media";
import { cn } from "@/lib/utils";
import hamperWellmas from "@/assets/news/hampers/hamper-01-wellmas.png";
import hamperBronyaGlow from "@/assets/news/hampers/hamper-02-bronya-glow.png";
import hamperAkwaabaBronya from "@/assets/news/hampers/hamper-03-akwaaba-bronya.png";
import hamperBronyalicious from "@/assets/news/hampers/hamper-04-bronyalicious.png";
import hamperSantaPure from "@/assets/news/hampers/hamper-05-santa-pure.png";
import cerealsScene from "@/assets/ranges/scene-cereals.webp";
import "./news-events.css";

/**
 * Christmas hampers. The photographs are the supplied ones, shown whole and unaltered. Names and
 * prices are exactly those printed on each photograph. To add or change a hamper, edit this list.
 */
const HAMPERS = [
  { name: "Wellmas Hamper", price: "GH¢418.00", src: hamperWellmas, width: 1131, height: 1377 },
  { name: "Bronya Glow", price: "GH¢345.00", src: hamperBronyaGlow, width: 1122, height: 1402 },
  { name: "Akwaaba Bronya", price: "GH¢250.00", src: hamperAkwaabaBronya, width: 1122, height: 1396 },
  { name: "Bronyalicious Package", price: "GH¢675.00", src: hamperBronyalicious, width: 1110, height: 1402 },
  { name: "Santa Pure", price: "GH¢460.00", src: hamperSantaPure, width: 1122, height: 1392 },
] as const;

/** Where the supplied hamper images say orders are placed. */
const HAMPER_ORDER_URL = "https://plants-and-pure-hampers.netlify.app";

function HamperCarousel() {
  const [viewport, embla] = useEmblaCarousel({
    loop: true,
    duration: typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : 30,
  });
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!embla) return;
    const sync = () => setIndex(embla.selectedScrollSnap());
    sync();
    embla.on("select", sync);
    embla.on("reInit", sync);
    return () => {
      embla.off("select", sync);
      embla.off("reInit", sync);
    };
  }, [embla]);

  const prev = useCallback(() => embla?.scrollPrev(), [embla]);
  const next = useCallback(() => embla?.scrollNext(), [embla]);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); prev(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); next(); }
  };

  const current = HAMPERS[index] ?? HAMPERS[0];

  return (
    <div role="group" aria-roledescription="carousel" aria-label="Christmas hampers">
      <div className="pp-news-stage">
        <div ref={viewport} className="pp-news-viewport" tabIndex={0} onKeyDown={onKeyDown} aria-label="Hamper photographs. Use the arrow keys to move between them.">
          <div className="pp-news-track">
            {HAMPERS.map((h, i) => (
              <div key={h.name} className="pp-news-slide" role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${HAMPERS.length}`}>
                <img
                  src={h.src}
                  alt={`${h.name} Christmas hamper, ${h.price}`}
                  width={h.width}
                  height={h.height}
                  loading={i === 0 ? "eager" : "lazy"}
                  decoding="async"
                  draggable={false}
                />
              </div>
            ))}
          </div>
        </div>
        <button type="button" className="pp-news-arrow pp-news-arrow-prev" aria-label="Previous hamper" onClick={prev}>
          <ArrowLeft aria-hidden="true" />
        </button>
        <button type="button" className="pp-news-arrow pp-news-arrow-next" aria-label="Next hamper" onClick={next}>
          <ArrowRight aria-hidden="true" />
        </button>
        <div className="pp-news-dots" role="group" aria-label="Choose a hamper">
          {HAMPERS.map((h, i) => (
            <button
              key={h.name}
              type="button"
              className="pp-news-dot"
              aria-label={`Show ${h.name}`}
              aria-current={i === index ? "true" : undefined}
              onClick={() => embla?.scrollTo(i)}
            />
          ))}
        </div>
      </div>

      <div className="pp-news-caption">
        <p className="pp-news-caption-text" aria-live="polite" key={current.name}>
          <span className="font-display text-xl text-heading sm:text-2xl">{current.name}</span>
          <span className="pp-news-price type-label">Package price {current.price}</span>
        </p>
      </div>
    </div>
  );
}

/**
 * Cereals teaser. Uses src/assets/news/cereals-teaser.mp4 (or .webm) when it exists; otherwise a
 * clearly labelled placeholder is shown over an existing site image. No product, flavour or date
 * is shown or implied.
 */
function CerealsTeaser() {
  const video = cerealsTeaserVideo();
  const poster = cerealsTeaserPoster() ?? cerealsScene;

  if (video) {
    return (
      <div className="pp-news-video">
        <video controls playsInline preload="metadata" poster={poster} aria-label="Teaser: cereals are coming to Plants & Pure">
          <source src={video} />
        </video>
      </div>
    );
  }
  return (
    <div className="pp-news-video pp-news-video-placeholder" role="img" aria-label="Cereals teaser video, to be added">
      <img src={poster} alt="" width={880} height={1100} loading="lazy" decoding="async" />
      <div className="pp-news-video-cover">
        <span className="pp-news-play" aria-hidden="true"><Play fill="currentColor" /></span>
        <span className="type-label">Teaser video placeholder</span>
        <span className="font-mono text-xs">cereals-teaser.mp4</span>
      </div>
    </div>
  );
}

type Story = {
  id: string;
  kicker: string;
  headline: string;
  paragraphs: string[];
  closing: string;
  media: ReactNode;
  action?: ReactNode;
};

const STORIES: Story[] = [
  {
    id: "christmas-hampers",
    kicker: "Christmas at Plants & Pure",
    headline: "Christmas Hampers Are Here!",
    paragraphs: [
      "Make the festive season even more special with Plants & Pure Christmas Hampers. Thoughtfully put together to bring joy, wellness and a little extra love to your celebrations, our hampers make wonderful gifts for family, friends and loved ones.",
      "Whether you're sharing the season with family or surprising someone special, there's something meaningful waiting for you.",
    ],
    closing: "Celebrate Christmas with Plants & Pure.",
    media: <HamperCarousel />,
    action: (
      <Button asChild size="lg">
        <a href={HAMPER_ORDER_URL} target="_blank" rel="noopener noreferrer">
          Order a hamper <ExternalLink aria-hidden="true" />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </Button>
    ),
  },
  {
    id: "cereals",
    kicker: "Coming soon",
    headline: "Something New Is Coming!",
    paragraphs: [
      "We're always looking for new ways to bring quality and convenience to your everyday living. As part of that commitment, we're expanding our collection with something exciting: cereals!",
      "A new addition is on its way, and we can't wait for you to experience it. Stay tuned as we prepare to bring you even more choices, delivering nothing but the best, as always.",
    ],
    closing: "Coming Soon!",
    media: <CerealsTeaser />,
  },
];

export function NewsEvents() {
  return (
    <section aria-label="News and events" className="container-page space-y-20 pb-24 sm:space-y-28 sm:pb-32">
      {STORIES.map((story, i) => {
        // Alternate the sides: odd stories put the image on the left, even ones on the right.
        const imageRight = i % 2 === 1;
        return (
          <article key={story.id} aria-labelledby={`news-${story.id}`} className="grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
            <Reveal variant={imageRight ? "right" : "left"} className={cn("min-w-0", imageRight && "lg:order-2")}>
              {story.media}
            </Reveal>
            <Reveal delay={80} className={cn("min-w-0", imageRight && "lg:order-1")}>
              <p className="type-label text-brand">{story.kicker}</p>
              <h2 id={`news-${story.id}`} className="type-section mt-3 text-heading">{story.headline}</h2>
              <div className="mt-5 max-w-prose space-y-4">
                {story.paragraphs.map((p) => (
                  <p key={p} className="type-body text-muted-foreground">{p}</p>
                ))}
                <p className="font-display text-xl text-heading sm:text-2xl">{story.closing}</p>
              </div>
              {story.action && <div className="mt-8">{story.action}</div>}
            </Reveal>
          </article>
        );
      })}
    </section>
  );
}
