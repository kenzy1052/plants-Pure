/**
 * Photography the company supplies for the Operations page and the recipe pages. The files are
 * picked up by name from src/assets/recipes/ and src/assets/operations/ (see the README.md in each),
 * so adding a photo needs no code change. A missing file makes the page show a labelled placeholder
 * instead of a broken image. No stock or AI imagery is ever substituted.
 */
const recipeFiles = import.meta.glob<string>("/src/assets/recipes/*.webp", { eager: true, import: "default" });
const operationsFiles = import.meta.glob<string>("/src/assets/operations/*.{webp,png,svg}", { eager: true, import: "default" });

/** URL of a recipe photo, or undefined until the file has been added. */
export function recipePhoto(file: string): string | undefined {
  return recipeFiles[`/src/assets/recipes/${file}`];
}

/** URL of an Operations photo or logo by base name (webp, png or svg), or undefined until added. */
export function operationsPhoto(base: string): string | undefined {
  for (const ext of ["webp", "png", "svg"]) {
    const hit = operationsFiles[`/src/assets/operations/${base}.${ext}`];
    if (hit) return hit;
  }
  return undefined;
}
