/**
 * Starters & Salads recipes. The five titles are the ones already shown on the homepage
 * (RecipesPreview). Only Plants & Pure products that exist in the range are used as ingredients:
 * `product` must match a `name` in STUDIO_RANGE (src/assets/company/index.ts).
 *
 * Photography: the company supplies one photo per recipe as `src/assets/recipes/<photo>`.
 * Until it is added the page shows a labelled placeholder (see src/lib/editorial-images.ts).
 */

export type RecipeProduct =
  | "Cinnamon powder"
  | "Garlic powder"
  | "Curry powder"
  | "Ginger powder"
  | "Ground white pepper"
  | "Ground black pepper"
  | "All spice blend"
  | "Anise seeds"
  | "Rosemary powder"
  | "Cloves powder"
  | "Onion powder"
  | "Sorghum (waakye leaves) powder"
  | "Virgin coconut oil";

export type RecipeIngredient = {
  /** Quantity and unit, e.g. "2 tsp". Empty for "to taste" lines. */
  qty: string;
  item: string;
  note?: string;
  /** Set when this line is a Plants & Pure product. */
  product?: RecipeProduct;
};

export type Recipe = {
  slug: string;
  title: string;
  category: "Starters & Salads";
  /** Photo file expected in src/assets/recipes/. */
  photo: string;
  intro: string;
  prepMinutes: number;
  cookMinutes: number;
  /** Extra resting or chilling time that is neither prep nor cooking. */
  restMinutes?: number;
  serves: string;
  ingredientGroups: { heading?: string; items: RecipeIngredient[] }[];
  steps: { title: string; body: string }[];
  serving: string;
  /** How each Plants & Pure product is used in this recipe. */
  productUses: { product: RecipeProduct; use: string }[];
};

export const RECIPES: Recipe[] = [
  {
    slug: "garden-herb-salad",
    title: "Garden Herb Salad",
    category: "Starters & Salads",
    photo: "garden-herb-salad.webp",
    intro:
      "A bright, leafy salad built around soft herbs and crisp vegetables, finished with a rosemary and garlic dressing that tastes of the garden rather than the bottle. It needs no cooking and goes with almost any meal.",
    prepMinutes: 15,
    cookMinutes: 0,
    serves: "Serves 4 as a starter",
    ingredientGroups: [
      {
        heading: "The salad",
        items: [
          { qty: "200 g", item: "mixed salad leaves", note: "lettuce, rocket or baby spinach" },
          { qty: "1", item: "large cucumber", note: "halved lengthways and sliced" },
          { qty: "2", item: "spring onions", note: "finely sliced" },
          { qty: "1 small bunch", item: "fresh parsley", note: "leaves picked" },
          { qty: "1 small bunch", item: "fresh basil or mint", note: "leaves torn" },
          { qty: "1", item: "ripe avocado", note: "stoned and sliced" },
        ],
      },
      {
        heading: "The dressing",
        items: [
          { qty: "3 tbsp", item: "olive oil" },
          { qty: "1 tbsp", item: "lemon juice" },
          { qty: "½ tsp", item: "Rosemary Powder", product: "Rosemary powder" },
          { qty: "¼ tsp", item: "Garlic Powder", product: "Garlic powder" },
          { qty: "¼ tsp", item: "Ground Black Pepper", product: "Ground black pepper" },
          { qty: "¼ tsp", item: "salt", note: "or to taste" },
        ],
      },
    ],
    steps: [
      { title: "Wash and dry the leaves", body: "Rinse the salad leaves, parsley and basil in cold water, then dry them thoroughly in a salad spinner or between two clean tea towels. Wet leaves dilute the dressing and go limp quickly." },
      { title: "Prepare the vegetables", body: "Slice the cucumber into thin half-moons and the spring onions into thin rings. Halve the avocado, remove the stone and slice the flesh, but leave it until the very end to avoid browning." },
      { title: "Make the dressing", body: "In a small bowl or jar, combine the lemon juice, Rosemary Powder, Garlic Powder, Ground Black Pepper and salt. Stir well, then add the olive oil and whisk (or shake the closed jar) until it thickens slightly. Leave it for 5 minutes so the dried seasonings soften and release their flavour." },
      { title: "Combine the base", body: "Put the leaves, cucumber, spring onions, parsley and basil into a large, wide bowl. Toss gently with your hands so everything is evenly mixed." },
      { title: "Dress the salad", body: "Stir the dressing once more, then drizzle over about two thirds of it. Toss lightly until the leaves are just coated. Taste a leaf and add more dressing or a pinch of salt if needed." },
      { title: "Finish and serve", body: "Arrange the avocado slices on top, spoon over any remaining dressing and serve immediately." },
    ],
    serving:
      "Serve straight away, on chilled plates if you can, as a fresh opener before grilled fish or chicken, or alongside rice dishes. The dressing can be made up to a day ahead and kept covered in the fridge; bring it to room temperature and whisk before using.",
    productUses: [
      { product: "Rosemary powder", use: "Gives the dressing a gentle, woody herbal note that blends smoothly with no stalks to pick out." },
      { product: "Garlic powder", use: "Adds an even background of garlic without the harshness of raw cloves." },
      { product: "Ground black pepper", use: "Brings warmth and a clean, peppery finish to the oil and lemon." },
    ],
  },
  {
    slug: "spiced-chickpea-salad",
    title: "Spiced Chickpea Salad",
    category: "Starters & Salads",
    photo: "spiced-chickpea-salad.webp",
    intro:
      "Golden, curry-spiced chickpeas crisped in coconut oil, tossed with tomato, cucumber and fresh coriander. Warm, savoury and filling, it works as a starter or a light lunch.",
    prepMinutes: 15,
    cookMinutes: 10,
    serves: "Serves 4 as a starter, 2 as a light main",
    ingredientGroups: [
      {
        heading: "The spiced chickpeas",
        items: [
          { qty: "2 × 400 g tins", item: "chickpeas", note: "drained and rinsed (about 480 g drained)" },
          { qty: "2 tbsp", item: "Virgin Coconut Oil", product: "Virgin coconut oil" },
          { qty: "2 tsp", item: "Curry Powder", product: "Curry powder" },
          { qty: "1 tsp", item: "Garlic Powder", product: "Garlic powder" },
          { qty: "½ tsp", item: "Ground Black Pepper", product: "Ground black pepper" },
          { qty: "½ tsp", item: "salt" },
        ],
      },
      {
        heading: "The salad",
        items: [
          { qty: "3", item: "ripe tomatoes", note: "deseeded and diced" },
          { qty: "1", item: "cucumber", note: "diced" },
          { qty: "½", item: "red onion", note: "very finely sliced" },
          { qty: "1 small bunch", item: "fresh coriander or parsley", note: "roughly chopped" },
        ],
      },
      {
        heading: "The dressing",
        items: [
          { qty: "2 tbsp", item: "lemon or lime juice" },
          { qty: "1 tbsp", item: "olive oil" },
          { qty: "1 tsp", item: "honey", note: "optional" },
          { qty: "pinch", item: "salt" },
        ],
      },
    ],
    steps: [
      { title: "Dry the chickpeas", body: "Drain the chickpeas, rinse them well and pat them completely dry with a clean tea towel or kitchen paper. Dry chickpeas turn crisp in the pan; wet ones steam and stay soft." },
      { title: "Mix the seasoning", body: "In a small bowl, stir together the Curry Powder, Garlic Powder, Ground Black Pepper and salt so the spices are evenly blended." },
      { title: "Heat the oil", body: "Warm the Virgin Coconut Oil in a large frying pan over medium-high heat until it melts and shimmers, about 1 minute." },
      { title: "Fry the chickpeas", body: "Add the chickpeas in a single layer and fry for 5 to 6 minutes, shaking the pan every minute, until they are lightly golden and starting to crisp." },
      { title: "Add the spices", body: "Lower the heat to medium. Sprinkle over the spice mix and stir constantly for 2 to 3 minutes, until fragrant and evenly coated. Do not let the spices catch and burn; if the pan looks dry, splash in a teaspoon of water. Tip the chickpeas onto a plate and leave them to cool for 5 minutes." },
      { title: "Make the dressing", body: "Whisk the lemon or lime juice, olive oil, honey (if using) and a pinch of salt in a small bowl." },
      { title: "Prepare the salad base", body: "Place the tomatoes, cucumber, red onion and coriander in a large bowl. If the onion tastes sharp, soak the slices in cold water for 5 minutes, then drain." },
      { title: "Assemble", body: "Add the warm chickpeas to the bowl, pour over the dressing and toss gently. Taste and adjust with salt or a little more citrus juice." },
    ],
    serving:
      "Serve while the chickpeas are still slightly warm, with extra coriander on top. For a fuller meal, spoon it over rice or serve with flatbread. The chickpeas stay crisp for about an hour once dressed; if preparing ahead, keep them separate and combine just before serving.",
    productUses: [
      { product: "Virgin coconut oil", use: "The frying fat for the chickpeas, giving a light, rounded sweetness and a crisp edge." },
      { product: "Curry powder", use: "The backbone of the seasoning, adding warm, golden spice to every chickpea." },
      { product: "Garlic powder", use: "Clings evenly to the chickpeas and will not scorch the way fresh garlic can in a hot pan." },
      { product: "Ground black pepper", use: "Adds a little heat that lifts the curry flavours." },
    ],
  },
  {
    slug: "ginger-citrus-starter",
    title: "Ginger Citrus Starter",
    category: "Starters & Salads",
    photo: "ginger-citrus-starter.webp",
    intro:
      "Juicy orange and grapefruit segments with creamy avocado and mint, dressed in a lime and honey dressing warmed with ginger. Light, refreshing and ideal before a rich main course.",
    prepMinutes: 20,
    cookMinutes: 0,
    restMinutes: 10,
    serves: "Serves 4 as a starter",
    ingredientGroups: [
      {
        heading: "The salad",
        items: [
          { qty: "3", item: "large oranges" },
          { qty: "1", item: "pink or white grapefruit", note: "or 2 more oranges" },
          { qty: "1", item: "ripe but firm avocado" },
          { qty: "¼", item: "small red onion", note: "very thinly sliced" },
          { qty: "10 to 12", item: "fresh mint leaves", note: "torn" },
        ],
      },
      {
        heading: "The ginger dressing",
        items: [
          { qty: "juice of 1", item: "lime", note: "about 2 tbsp" },
          { qty: "2 tbsp", item: "olive oil" },
          { qty: "1 tbsp", item: "honey" },
          { qty: "½ tsp", item: "Ginger Powder", product: "Ginger powder" },
          { qty: "a pinch", item: "Ground White Pepper", product: "Ground white pepper" },
          { qty: "a pinch", item: "salt" },
        ],
      },
    ],
    steps: [
      { title: "Make the dressing first", body: "In a small bowl, whisk the lime juice, honey, Ginger Powder, Ground White Pepper and salt until the honey dissolves. Whisk in the olive oil. Leave to stand for 10 minutes so the ginger softens and its flavour spreads through the dressing." },
      { title: "Segment the citrus", body: "Slice the top and bottom off each orange and the grapefruit. Stand each fruit on a board and cut away the peel and white pith in strips, following the curve of the fruit. Hold the fruit over a bowl and cut between the membranes to release clean segments, letting the juice drip into the bowl." },
      { title: "Drain the segments", body: "Lift the segments out of the bowl and arrange them on a serving platter or four plates. Keep the juice that collects in the bowl; you can drink it or add a tablespoon to the dressing for extra freshness." },
      { title: "Add the onion", body: "Scatter the thin red onion slices over the citrus. If you prefer a milder bite, soak the slices in cold water for 5 minutes and drain before adding." },
      { title: "Slice the avocado", body: "Halve and stone the avocado, peel it, and cut the flesh into slices or chunks. Tuck them among the citrus segments." },
      { title: "Dress and finish", body: "Whisk the dressing again and spoon it over the salad. Top with the torn mint leaves and serve." },
    ],
    serving:
      "Serve chilled or at cool room temperature, within 20 minutes of dressing so the avocado stays fresh. It pairs well with grilled fish, roast chicken or a rich stew. Segment the citrus up to 2 hours ahead and keep it covered in the fridge, adding the avocado and dressing at the last moment.",
    productUses: [
      { product: "Ginger powder", use: "Warms the citrus dressing with a clean, spicy ginger flavour that stands up to the sweetness of honey and fruit." },
      { product: "Ground white pepper", use: "A subtle, even heat that adds depth without flecking the dressing dark." },
    ],
  },
  {
    slug: "cinnamon-carrot-soup",
    title: "Cinnamon Carrot Soup",
    category: "Starters & Salads",
    photo: "cinnamon-carrot-soup.webp",
    intro:
      "A velvety, naturally sweet carrot soup warmed with cinnamon and ginger. Simple to make, comforting to eat, and a gentle way to open a meal.",
    prepMinutes: 15,
    cookMinutes: 30,
    serves: "Serves 4 as a starter",
    ingredientGroups: [
      {
        items: [
          { qty: "1 tbsp", item: "Virgin Coconut Oil", product: "Virgin coconut oil" },
          { qty: "1", item: "medium onion", note: "chopped" },
          { qty: "3", item: "garlic cloves", note: "finely chopped" },
          { qty: "700 g", item: "carrots", note: "peeled and sliced into 1 cm rounds" },
          { qty: "½ tsp", item: "Cinnamon Powder", product: "Cinnamon powder", note: "plus a pinch to finish" },
          { qty: "½ tsp", item: "Ginger Powder", product: "Ginger powder" },
          { qty: "750 ml", item: "vegetable or chicken stock", note: "hot" },
          { qty: "1 tbsp", item: "lemon juice" },
          { qty: "½ tsp", item: "salt", note: "adjust to taste, depending on the stock" },
          { qty: "to serve", item: "plain yoghurt or a swirl of cream", note: "optional" },
        ],
      },
    ],
    steps: [
      { title: "Soften the onion", body: "Melt the Virgin Coconut Oil in a large pot over medium heat. Add the chopped onion and cook gently for 5 to 6 minutes, stirring often, until soft and translucent but not browned." },
      { title: "Add the garlic", body: "Stir in the garlic and cook for 1 minute, until fragrant. Do not let it colour or it will turn bitter." },
      { title: "Toast the spices", body: "Add the Cinnamon Powder and Ginger Powder and stir for 30 seconds so they warm in the oil and release their aroma." },
      { title: "Add the carrots and stock", body: "Add the carrots and stir to coat them in the spiced onions. Pour in the hot stock and add the salt. Bring to the boil, then reduce to a gentle simmer." },
      { title: "Simmer until tender", body: "Partly cover the pot and simmer for 20 to 25 minutes, until the carrots are completely soft and break easily when pressed with a spoon." },
      { title: "Blend until smooth", body: "Take the pot off the heat and let it cool for a few minutes. Blend with a stick blender until completely smooth, or work in batches in a blender, filling it no more than half full and holding the lid firmly. Add a splash of hot water if the soup is thicker than you like." },
      { title: "Season and finish", body: "Return the soup to a low heat. Stir in the lemon juice, then taste and add salt if needed. The lemon should lift the sweetness without tasting sharp." },
    ],
    serving:
      "Ladle into warm bowls, add a spoonful of yoghurt or a swirl of cream if you like, and finish with a very light dusting of Cinnamon Powder. Serve with crusty bread or toasted slices. The soup keeps in the fridge for up to 3 days and freezes well for up to 2 months; reheat gently and loosen with a little water.",
    productUses: [
      { product: "Cinnamon powder", use: "Adds a gentle, sweet warmth that brings out the natural sweetness of the carrots." },
      { product: "Ginger powder", use: "Gives a mild background heat that balances the sweetness and keeps the soup lively." },
      { product: "Virgin coconut oil", use: "Used to soften the onion, adding a subtle, rounded richness." },
    ],
  },
  {
    slug: "chilli-lime-slaw",
    title: "Chilli Lime Slaw",
    category: "Starters & Salads",
    photo: "chilli-lime-slaw.webp",
    intro:
      "Crunchy cabbage and carrot in a sharp lime dressing with fresh chilli and a pepper kick. A bright, oil-light slaw that cuts through grilled and fried dishes.",
    prepMinutes: 20,
    cookMinutes: 0,
    restMinutes: 15,
    serves: "Serves 4 to 6 as a side or starter",
    ingredientGroups: [
      {
        heading: "The slaw",
        items: [
          { qty: "½", item: "small white or green cabbage", note: "about 400 g, finely shredded" },
          { qty: "2", item: "medium carrots", note: "peeled and coarsely grated" },
          { qty: "1", item: "small red onion", note: "very thinly sliced" },
          { qty: "1 small bunch", item: "fresh coriander", note: "roughly chopped" },
        ],
      },
      {
        heading: "The chilli lime dressing",
        items: [
          { qty: "juice of 2", item: "limes", note: "about 4 tbsp" },
          { qty: "2 tbsp", item: "olive or vegetable oil" },
          { qty: "1 tsp", item: "honey or sugar" },
          { qty: "1", item: "fresh red chilli", note: "deseeded and finely chopped; use less for a milder slaw" },
          { qty: "½ tsp", item: "Garlic Powder", product: "Garlic powder" },
          { qty: "½ tsp", item: "Ground Black Pepper", product: "Ground black pepper" },
          { qty: "½ tsp", item: "salt" },
        ],
      },
    ],
    steps: [
      { title: "Shred the cabbage", body: "Remove any tough outer leaves, cut the cabbage into quarters and remove the core. Shred as finely as you can with a sharp knife or a mandoline. Fine shreds soften evenly in the dressing." },
      { title: "Prepare the other vegetables", body: "Grate the carrots on the coarse side of a box grater and slice the red onion very thinly. Put the cabbage, carrots and onion into a large mixing bowl." },
      { title: "Make the dressing", body: "In a small bowl or jar, whisk the lime juice, honey, chopped chilli, Garlic Powder, Ground Black Pepper and salt until the honey dissolves. Add the oil and whisk again until combined." },
      { title: "Dress the slaw", body: "Pour the dressing over the vegetables and toss thoroughly, using your hands to massage it in for about 1 minute. This lightly softens the cabbage so it absorbs the flavours." },
      { title: "Rest", body: "Cover and leave to stand for 15 minutes at room temperature, tossing once halfway. The cabbage will release some liquid and become more tender while staying crunchy." },
      { title: "Finish", body: "Stir in the coriander just before serving. Taste and add more salt, lime juice or chilli as you like." },
    ],
    serving:
      "Serve cool, spooned alongside grilled meat or fish, fried plantain, jollof rice or in sandwiches and wraps. It is best within 2 hours, but keeps in the fridge for up to a day; drain any pooled liquid before serving and refresh with a squeeze of lime.",
    productUses: [
      { product: "Garlic powder", use: "Spreads an even garlic flavour through the dressing without raw sharpness." },
      { product: "Ground black pepper", use: "Provides a steady peppery heat that works with the fresh chilli." },
    ],
  },
];

export const STARTERS_AND_SALADS = RECIPES.filter((r) => r.category === "Starters & Salads");

export function getRecipe(slug: string): Recipe | undefined {
  return RECIPES.find((r) => r.slug === slug);
}

/** Neighbouring recipes in the collection; wraps around so every page has a previous and a next. */
export function recipeNeighbours(slug: string): { prev: Recipe; next: Recipe } | undefined {
  const list = STARTERS_AND_SALADS;
  const i = list.findIndex((r) => r.slug === slug);
  if (i < 0) return undefined;
  const prev = list[(i - 1 + list.length) % list.length];
  const next = list[(i + 1) % list.length];
  return prev && next ? { prev, next } : undefined;
}

export function formatMinutes(total: number): string {
  if (total <= 0) return "None";
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

export function totalMinutes(r: Recipe): number {
  return r.prepMinutes + r.cookMinutes + (r.restMinutes ?? 0);
}
