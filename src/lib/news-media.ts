/**
 * Media the company supplies for the News & Events page, picked up by name from src/assets/news/
 * (see the README.md there). Adding a file needs no code change; until it exists the page shows a
 * clearly labelled placeholder. Nothing is invented or substituted.
 */
const videoFiles = import.meta.glob<string>("/src/assets/news/cereals-teaser.{mp4,webm}", { eager: true, import: "default" });
const posterFiles = import.meta.glob<string>("/src/assets/news/cereals-teaser-poster.{webp,jpg,png}", { eager: true, import: "default" });

/** URL of the cereals teaser video, or undefined until cereals-teaser.mp4 (or .webm) is added. */
export function cerealsTeaserVideo(): string | undefined {
  return Object.values(videoFiles)[0];
}

/** URL of a dedicated teaser poster image, or undefined to use the fallback. */
export function cerealsTeaserPoster(): string | undefined {
  return Object.values(posterFiles)[0];
}
