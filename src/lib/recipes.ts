/**
 * Recipes: 11 in three categories (Salads 6, Main Course 2, Smoothies & Desserts 3).
 *
 * Plants & Pure products: `product` is a key of PRODUCT_NAMES. A product line is always printed with
 * its complete name ("Plants & Pure Garlic Powder"), never shortened. Products that are in the
 * company range (src/assets/company/index.ts) get a photo and a shop link on the recipe page;
 * "Thyme powder" and "Chilli powder" are named in the owner's recipe brief but are not in the
 * company range list yet, so they show as text only (no photo or shop link).
 *
 * Photography: the company supplies one photo per recipe as `src/assets/recipes/<photo>`.
 * Until it is added the page shows a neutral placeholder (see src/lib/editorial-images.ts).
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
  | "Thyme powder"
  | "Chilli powder"
  | "Sorghum (waakye leaves) powder"
  | "Virgin coconut oil";

/** Complete product names as they are written in recipes. */
export const PRODUCT_NAMES: Record<RecipeProduct, string> = {
  "Cinnamon powder": "Plants & Pure Cinnamon Powder",
  "Garlic powder": "Plants & Pure Garlic Powder",
  "Curry powder": "Plants & Pure Curry Powder",
  "Ginger powder": "Plants & Pure Ginger Powder",
  "Ground white pepper": "Plants & Pure White Pepper",
  "Ground black pepper": "Plants & Pure Black Pepper",
  "All spice blend": "Plants & Pure All Spice Blend",
  "Anise seeds": "Plants & Pure Anise Seeds",
  "Rosemary powder": "Plants & Pure Rosemary Powder",
  "Cloves powder": "Plants & Pure Cloves Powder",
  "Onion powder": "Plants & Pure Onion Powder",
  "Thyme powder": "Plants & Pure Thyme Powder",
  "Chilli powder": "Plants & Pure Chilli Powder",
  "Sorghum (waakye leaves) powder": "Plants & Pure Sorghum/Waakye Leaves Powder",
  "Virgin coconut oil": "Plants & Pure Coconut Oil",
};

export function productName(p: RecipeProduct): string {
  return PRODUCT_NAMES[p];
}

export type RecipeCategory = "Salads" | "Main Course" | "Smoothies & Desserts";

export type RecipeIngredient = {
  /** Quantity and unit, e.g. "2 teaspoons". "To taste" for seasoning lines. */
  qty: string;
  /** Ingredient name. Omit for a Plants & Pure product line: the product's full name is used. */
  item?: string;
  note?: string;
  /** Set when this line is a Plants & Pure product. */
  product?: RecipeProduct;
};

export type IngredientGroup = {
  heading?: string;
  /** Short line under the heading, e.g. "optional" or "use one, not both". */
  note?: string;
  items: RecipeIngredient[];
};

export type Callout = { title: string; body: string };

export type Recipe = {
  slug: string;
  title: string;
  category: RecipeCategory;
  /** Photo file expected in src/assets/recipes/. */
  photo: string;
  /** Short description. */
  intro: string;
  /** Preparation time as written for the recipe, e.g. "15–20 minutes". */
  prepTime: string;
  /** Cooking or baking time, when it is separate from preparation. */
  cookTime?: string;
  /** Chilling time, when the recipe needs it. */
  chillTime?: string;
  /** Short time label for recipe cards. */
  cardTime: string;
  serves?: string;
  /** Notes shown above the ingredients (quantity accuracy, product substitutions). */
  callouts?: Callout[];
  ingredientGroups: IngredientGroup[];
  steps: string[];
  /** Serving suggestion, when the method does not already end with one. */
  serving?: string;
  /** How each Plants & Pure product is used in this recipe. */
  productUses: { product: RecipeProduct; use: string }[];
};

export const RECIPES: Recipe[] = [
  /* ---------------------------------- SALADS ---------------------------------- */
  {
    slug: "spicy-chicken-salad",
    title: "Spicy Chicken Salad",
    category: "Salads",
    photo: "spicy-chicken-salad.webp",
    intro: "A fresh, satisfying salad topped with seasoned pan-cooked chicken and a creamy, spicy yoghurt dressing.",
    prepTime: "15–20 minutes",
    cardTime: "15–20 min",
    ingredientGroups: [
      {
        heading: "For the salad",
        items: [
          { qty: "2", item: "chicken breasts", note: "approximately 300–400g" },
          { qty: "4 cups", item: "lettuce" },
          { qty: "1 medium", item: "carrot" },
          { qty: "2 medium", item: "tomatoes" },
          { qty: "1", item: "cucumber" },
          { qty: "1–2 tablespoons", item: "cooking oil" },
        ],
      },
      {
        heading: "For the chicken seasoning",
        items: [
          { qty: "1 teaspoon", item: "paprika" },
          { qty: "½ teaspoon", product: "Thyme powder" },
          { qty: "½ teaspoon", product: "Onion powder" },
          { qty: "½ teaspoon", product: "Garlic powder" },
          { qty: "½ teaspoon", item: "salt" },
          { qty: "1 teaspoon", item: "dried parsley" },
        ],
      },
      {
        heading: "For the dressing",
        items: [
          { qty: "6 tablespoons", item: "Greek yoghurt" },
          { qty: "2 teaspoons", item: "mustard" },
          { qty: "2–3 teaspoons", item: "hot sauce" },
          { qty: "½ teaspoon", product: "Garlic powder" },
          { qty: "¼ teaspoon", item: "salt" },
        ],
      },
    ],
    steps: [
      "Wash and prepare the lettuce, carrot, tomatoes and cucumber.",
      "Season the chicken with paprika, Plants & Pure Thyme Powder, Plants & Pure Onion Powder, Plants & Pure Garlic Powder, salt and dried parsley.",
      "Heat the cooking oil in a pan.",
      "Cook the chicken for approximately 7–8 minutes, turning as necessary, until fully cooked. The internal temperature should reach 74°C.",
      "Mix the Greek yoghurt, mustard, hot sauce, Plants & Pure Garlic Powder and salt to prepare the dressing.",
      "Slice the cooked chicken.",
      "Arrange the vegetables in a bowl, add the chicken and drizzle with the dressing.",
      "Serve fresh.",
    ],
    productUses: [
      { product: "Thyme powder", use: "Gives the chicken seasoning an earthy, herbal depth." },
      { product: "Onion powder", use: "Adds an even, savoury onion flavour to the chicken without any chopping." },
      { product: "Garlic powder", use: "Seasons the chicken and the yoghurt dressing with a smooth garlic note." },
    ],
  },
  {
    slug: "healthy-chicken-caesar-salad",
    title: "Healthy Chicken Caesar Salad",
    category: "Salads",
    photo: "healthy-chicken-caesar-salad.webp",
    intro: "A lighter Caesar-style salad featuring crisp lettuce, chicken, crunchy croutons and a creamy yoghurt-based dressing.",
    prepTime: "25–30 minutes",
    cardTime: "25–30 min",
    ingredientGroups: [
      {
        items: [
          { qty: "2", item: "chicken breasts" },
          { qty: "5–6 cups", item: "romaine lettuce" },
          { qty: "1 cup", item: "bread croutons" },
          { qty: "1 cup", item: "cherry tomatoes" },
          { qty: "½ cup", item: "Greek yoghurt" },
          { qty: "1 tablespoon", item: "lemon juice" },
          { qty: "1 teaspoon", item: "Dijon mustard" },
          { qty: "½ teaspoon", product: "Garlic powder", note: "or 1 small garlic clove" },
          { qty: "2 tablespoons", item: "grated Parmesan cheese" },
          { qty: "1 tablespoon", item: "olive oil" },
          { qty: "To taste", product: "Ground black pepper" },
          { qty: "To taste", item: "salt" },
        ],
      },
    ],
    steps: [
      "Season the chicken with salt, Plants & Pure Black Pepper and a little olive oil.",
      "Cook the chicken in a pan until fully cooked, then slice.",
      "Wash and dry the romaine lettuce.",
      "Mix the Greek yoghurt, lemon juice, Dijon mustard, garlic, Parmesan cheese and a little water if needed to create a smooth dressing.",
      "Cut the cherry tomatoes in half.",
      "Arrange the lettuce in a bowl and add the chicken, tomatoes and croutons.",
      "Pour over the dressing, toss gently and serve.",
    ],
    productUses: [
      { product: "Garlic powder", use: "Stirs smoothly into the yoghurt dressing for an even garlic flavour." },
      { product: "Ground black pepper", use: "Seasons the chicken and adds a gentle peppery finish." },
    ],
  },
  {
    slug: "classic-greek-salad",
    title: "Classic Greek Salad",
    category: "Salads",
    photo: "classic-greek-salad.webp",
    intro: "A refreshing Mediterranean-style salad with cucumber, tomatoes, olives, chickpeas and feta cheese.",
    prepTime: "15 minutes",
    cardTime: "15 min",
    ingredientGroups: [
      {
        heading: "For the salad",
        items: [
          { qty: "1", item: "cucumber" },
          { qty: "1", item: "red bell pepper" },
          { qty: "1 pint", item: "cherry or grape tomatoes" },
          { qty: "½", item: "red onion" },
          { qty: "1 can", item: "chickpeas", note: "drained and rinsed" },
          { qty: "½ lb", item: "feta cheese" },
          { qty: "½ cup", item: "Kalamata olives" },
        ],
      },
      {
        heading: "For the dressing",
        items: [
          { qty: "¼ cup", item: "olive oil" },
          { qty: "2 tablespoons", item: "red wine vinegar" },
          { qty: "1 teaspoon", item: "Dijon mustard" },
          { qty: "1 teaspoon", item: "dried oregano" },
          { qty: "½ teaspoon", product: "Garlic powder" },
          { qty: "To taste", product: "Ground black pepper" },
          { qty: "To taste", item: "salt" },
        ],
      },
    ],
    steps: [
      "Chop the cucumber, bell pepper, tomatoes and red onion.",
      "Rinse and drain the chickpeas.",
      "Combine the vegetables, chickpeas and olives in a large bowl.",
      "Whisk together the olive oil, vinegar, Dijon mustard, oregano, Plants & Pure Garlic Powder, salt and Plants & Pure Black Pepper.",
      "Pour the dressing over the salad.",
      "Add the feta cheese and toss gently.",
      "Serve fresh.",
    ],
    productUses: [
      { product: "Garlic powder", use: "Blends evenly into the oil and vinegar dressing." },
      { product: "Ground black pepper", use: "Adds a clean, peppery warmth to the dressing." },
    ],
  },
  {
    slug: "avocado-garden-salad",
    title: "Avocado Garden Salad",
    category: "Salads",
    photo: "avocado-garden-salad.webp",
    intro: "A simple, colourful garden salad featuring creamy avocado and fresh vegetables with a light lemon dressing.",
    prepTime: "15 minutes",
    cardTime: "15 min",
    ingredientGroups: [
      {
        items: [
          { qty: "6 cups", item: "mixed salad greens" },
          { qty: "3 medium", item: "tomatoes" },
          { qty: "5", item: "green onions" },
          { qty: "1 small", item: "cucumber" },
          { qty: "2", item: "ripe avocados" },
          { qty: "3 tablespoons", item: "fresh lemon juice" },
          { qty: "⅓ teaspoon", product: "Garlic powder" },
          { qty: "1 teaspoon", product: "Ground black pepper" },
          { qty: "½ teaspoon", item: "salt" },
          { qty: "2 tablespoons", item: "olive oil" },
        ],
      },
    ],
    steps: [
      "Wash and dry the salad greens.",
      "Chop the tomatoes, green onions and cucumber.",
      "Cut the avocados into slices or cubes.",
      "Mix the lemon juice, olive oil, Plants & Pure Garlic Powder, Plants & Pure Black Pepper and salt.",
      "Combine the greens and chopped vegetables in a bowl.",
      "Add the avocado.",
      "Drizzle with the dressing and toss gently.",
      "Serve immediately.",
    ],
    productUses: [
      { product: "Garlic powder", use: "Gives the lemon dressing a mild garlic flavour with no raw bite." },
      { product: "Ground black pepper", use: "Lifts the avocado and lemon with a fresh, peppery note." },
    ],
  },
  {
    slug: "crunchy-plantain-garden-salad",
    title: "Crunchy Plantain Garden Salad",
    category: "Salads",
    photo: "crunchy-plantain-garden-salad.webp",
    intro: "A creative garden salad combining fresh vegetables with crispy, seasoned plantain cubes.",
    prepTime: "25–30 minutes",
    cardTime: "25–30 min",
    ingredientGroups: [
      {
        items: [
          { qty: "1 medium", item: "green plantain" },
          { qty: "2 tablespoons", product: "Virgin coconut oil" },
          { qty: "½ teaspoon", product: "Garlic powder" },
          { qty: "½ teaspoon", product: "Onion powder" },
          { qty: "4 cups", item: "lettuce" },
          { qty: "1", item: "cucumber" },
          { qty: "2", item: "tomatoes" },
          { qty: "1 medium", item: "carrot" },
          { qty: "¼", item: "red onion" },
          { qty: "To taste", item: "salt" },
        ],
      },
      {
        heading: "For the dressing",
        items: [
          { qty: "2 tablespoons", item: "lemon juice" },
          { qty: "2 tablespoons", item: "olive oil" },
          { qty: "To taste", product: "Ground black pepper" },
          { qty: "A little", item: "salt" },
        ],
      },
    ],
    steps: [
      "Peel the green plantain and cut it into small cubes.",
      "Season with Plants & Pure Garlic Powder, Plants & Pure Onion Powder and a little salt.",
      "Heat Plants & Pure Coconut Oil in a pan.",
      "Fry the plantain cubes until golden and cooked through.",
      "Wash and prepare the lettuce, cucumber, tomatoes, carrot and red onion.",
      "Mix the lemon juice, olive oil, Plants & Pure Black Pepper and salt to make the dressing.",
      "Arrange the vegetables in a bowl.",
      "Add the crispy plantain cubes.",
      "Drizzle with the dressing and serve.",
    ],
    productUses: [
      { product: "Virgin coconut oil", use: "The frying oil for the plantain, giving a light sweetness and a crisp, golden edge." },
      { product: "Garlic powder", use: "Seasons the plantain cubes evenly without burning in the pan." },
      { product: "Onion powder", use: "Adds a savoury onion flavour that clings to every cube." },
      { product: "Ground black pepper", use: "Brings a peppery warmth to the lemon and olive oil dressing." },
    ],
  },
  {
    slug: "cinnamon-ginger-fruit-salad",
    title: "Cinnamon & Ginger Fruit Salad",
    category: "Salads",
    photo: "cinnamon-ginger-fruit-salad.webp",
    intro: "A refreshing fruit salad with a lightly spiced yoghurt dressing.",
    prepTime: "15 minutes",
    chillTime: "A short time in the fridge before serving",
    cardTime: "15 min + chilling",
    ingredientGroups: [
      {
        items: [
          { qty: "½ can", item: "sliced peaches", note: "drained" },
          { qty: "1½", item: "oranges" },
          { qty: "1½", item: "apples" },
          { qty: "1", item: "banana" },
          { qty: "½ cup", item: "plain or Greek yoghurt" },
          { qty: "1½ teaspoons", item: "honey" },
          { qty: "¼ teaspoon", product: "Cinnamon powder" },
          { qty: "⅛ teaspoon", product: "Ginger powder" },
        ],
      },
    ],
    steps: [
      "Cut the peaches, oranges, apples and banana into bite-sized pieces.",
      "Place the fruit in a large bowl.",
      "Mix the yoghurt, honey, Plants & Pure Cinnamon Powder and Plants & Pure Ginger Powder.",
      "Pour the dressing over the fruit.",
      "Toss gently until evenly coated.",
      "Refrigerate briefly before serving.",
    ],
    productUses: [
      { product: "Cinnamon powder", use: "Adds sweet, warming spice to the yoghurt dressing." },
      { product: "Ginger powder", use: "A small pinch gives the dressing a gentle, zesty warmth." },
    ],
  },

  /* ------------------------------- MAIN COURSE ------------------------------- */
  {
    slug: "ghanaian-waakye",
    title: "Ghanaian Waakye",
    category: "Main Course",
    photo: "ghanaian-waakye.webp",
    intro: "A traditional Ghanaian rice and beans dish with the deep, characteristic colour and flavour of waakye.",
    prepTime: "15 minutes",
    cookTime: "About 1 hour 15 minutes",
    cardTime: "About 1 hr 30 min",
    serves: "4 to 6",
    ingredientGroups: [
      {
        items: [
          { qty: "1 cup", item: "black-eyed peas (cowpeas)", note: "about 200g, sorted and rinsed" },
          { qty: "2 cups", item: "rice", note: "about 400g" },
          { qty: "1–2 tablespoons", product: "Sorghum (waakye leaves) powder", note: "in place of the traditional waakye leaves" },
          { qty: "About 6 cups", item: "water", note: "about 1.5 litres in total" },
          { qty: "1 teaspoon", item: "salt", note: "or to taste" },
        ],
      },
    ],
    steps: [
      "Sort the black-eyed peas, picking out any stones or damaged beans, then rinse them well under cold running water until the water runs clear.",
      "Place the beans in a large, heavy-bottomed pot and cover with about 4 cups (1 litre) of water. Bring to the boil over a medium-high heat, skimming off any foam that rises to the surface.",
      "While the beans heat up, dissolve the Plants & Pure Sorghum/Waakye Leaves Powder in about 1 cup of warm water, stirring until there are no lumps. This takes the place of the traditional waakye leaves.",
      "Pour the dissolved Plants & Pure Sorghum/Waakye Leaves Powder into the pot with the beans and stir well. The water will take on the deep, dark waakye colour.",
      "Lower the heat, partly cover the pot and let the beans simmer gently for 30 to 40 minutes, until they begin to soften but still hold their shape. Top up with a little hot water if the level drops below the beans.",
      "Rinse the rice in a sieve under cold running water until the water runs mostly clear, then drain it well.",
      "Add the rice to the pot and stir once so that it is evenly spread through the beans.",
      "Add hot water as necessary, so that the liquid sits about 2cm above the rice and beans, then season with the salt and stir gently.",
      "Bring back to the boil, then cover with a tight-fitting lid and turn the heat down as low as it will go. Cook for 25 to 30 minutes, lifting the lid as little as possible, until the rice and beans are tender and fully cooked. If the pot looks dry before the rice is tender, sprinkle over a few tablespoons of hot water and cover again.",
      "Turn off the heat and leave the pot covered for 5 minutes so the rice finishes steaming, then fluff gently with a fork.",
      "Serve hot with suitable Ghanaian waakye accompaniments.",
    ],
    serving: "Serve hot with the accompaniments you would normally enjoy with waakye, such as shito, fried plantain, boiled eggs or gari.",
    productUses: [
      { product: "Sorghum (waakye leaves) powder", use: "Used in place of the traditional waakye leaves to give the rice and beans their characteristic colour and flavour." },
    ],
  },
  {
    slug: "ghanaian-jollof-rice",
    title: "Ghanaian Jollof Rice",
    category: "Main Course",
    // The supplied photograph keeps its original file name.
    photo: "peri-peri-jollof-rice.webp",
    intro: "A richly coloured Ghanaian jollof rice prepared with a roasted pepper and onion blend, seasoned chicken and a spicy tomato-based sauce.",
    prepTime: "20 minutes",
    cookTime: "About 1 hour 45 minutes",
    cardTime: "About 2 hours",
    serves: "4 to 6",
    ingredientGroups: [
      {
        heading: "For the pepper blend",
        items: [
          { qty: "3 large", item: "red bell peppers" },
          { qty: "1 large", item: "red onion", note: "roughly chopped" },
          { qty: "2 teaspoons", product: "Garlic powder" },
          { qty: "2 teaspoons", product: "Chilli powder", note: "adjust to taste" },
          { qty: "1 tablespoon", item: "paprika" },
          { qty: "1", item: "stock cube" },
          { qty: "1 teaspoon", product: "All spice blend", note: "used together with the stock cube" },
        ],
      },
      {
        heading: "For the chicken",
        items: [
          { qty: "1 kg", item: "chicken pieces" },
          { qty: "1 teaspoon", item: "salt" },
          { qty: "½ teaspoon", product: "Ground black pepper", note: "optional" },
          { qty: "½ teaspoon", product: "Ginger powder", note: "optional" },
          { qty: "2 tablespoons", item: "cooking oil", note: "for browning" },
        ],
      },
      {
        heading: "For the sauce and rice",
        items: [
          { qty: "1 large", item: "red onion", note: "finely chopped" },
          { qty: "3 tablespoons", item: "tomato paste" },
          { qty: "2 tablespoons", item: "cooking oil", note: "for frying" },
          { qty: "3 cups", item: "rice", note: "about 600g, washed" },
          { qty: "3 cups", item: "water", note: "about 750ml, plus a little more if needed" },
          { qty: "To taste", item: "salt" },
        ],
      },
    ],
    steps: [
      "Wash the red bell peppers, cut them in half, remove the seeds and white membranes, and cut the flesh into large chunks. Roughly chop one of the red onions into large pieces.",
      "Spread the bell peppers and the chopped onion on a baking tray and roast in a hot oven (220°C) for 20 to 25 minutes, turning once, until softened and lightly charred at the edges.",
      "Leave the roasted vegetables to cool for a few minutes, then transfer them, with any juices from the tray, into a blender or food processor.",
      "Add the Plants & Pure Garlic Powder, Plants & Pure Chilli Powder, paprika, stock cube and Plants & Pure All Spice Blend. Blend until completely smooth, adding a small splash of water only if the blender struggles. Set the blend aside.",
      "Season the chicken all over with the salt and, if you like, the optional Plants & Pure Black Pepper and Plants & Pure Ginger Powder. Leave it to stand for 10 minutes.",
      "Heat the 2 tablespoons of cooking oil for browning in a large, heavy-bottomed pot over a medium-high heat. Brown the chicken in batches for 3 to 4 minutes on each side, until golden, without overcrowding the pot. Transfer the chicken to a plate; it will finish cooking later.",
      "In the same pot, turn the heat down to medium, add the 2 tablespoons of cooking oil for frying and fry the finely chopped red onion for 3 to 4 minutes, until soft.",
      "Add the tomato paste and fry for 3 to 5 minutes, stirring constantly and scraping up the browned bits from the base of the pot, until the paste darkens and smells rich.",
      "Pour in the blended pepper mixture and cook over a medium heat, stirring often, for 15 to 20 minutes, until the sauce thickens, deepens in colour and the oil begins to rise to the surface.",
      "Add the water and stir well. Taste the sauce and adjust the seasoning with salt, then bring it to a gentle simmer.",
      "Add the washed rice and stir so that every grain is coated in the sauce. Level the surface and check that the rice is just covered by liquid, adding a splash of hot water if it is not.",
      "Cover the pot tightly (a layer of foil under the lid helps to hold in the steam) and turn the heat down as low as it will go. Cook for 25 to 30 minutes, stirring gently from the bottom once or twice, until the rice is tender and has absorbed most of the sauce.",
      "Nestle the browned chicken into the rice, or arrange it on top, then cover again and cook on a low heat for a further 10 minutes, until the chicken is fully cooked (74°C inside).",
      "Turn off the heat and leave the pot covered for 5 minutes, then fluff the rice gently with a fork and serve hot.",
    ],
    productUses: [
      { product: "Garlic powder", use: "Gives the pepper blend an even, savoury garlic flavour, with no peeling or chopping." },
      { product: "Chilli powder", use: "Brings the heat to the sauce; add more or less to suit your taste." },
      { product: "All spice blend", use: "Adds a rounded, savoury depth to the blend, alongside the stock cube." },
      { product: "Ground black pepper", use: "Optional: a peppery warmth in the chicken seasoning." },
      { product: "Ginger powder", use: "Optional: a warm, gingery note for the chicken." },
    ],
  },

  /* -------------------------- SMOOTHIES & DESSERTS -------------------------- */
  {
    slug: "pineapple-ginger-smoothie",
    title: "Pineapple & Ginger Smoothie",
    category: "Smoothies & Desserts",
    photo: "pineapple-ginger-smoothie.webp",
    intro: "A refreshing tropical smoothie with pineapple, banana and a gentle ginger flavour.",
    prepTime: "5 minutes",
    cardTime: "5 min",
    ingredientGroups: [
      {
        items: [
          { qty: "1½ cups", item: "fresh pineapple chunks" },
          { qty: "1", item: "ripe banana" },
          { qty: "½ cup", item: "Greek yoghurt" },
          { qty: "½ cup", item: "water or coconut water" },
          { qty: "¼ teaspoon", product: "Ginger powder" },
          { qty: "As needed", item: "ice cubes" },
          { qty: "1 teaspoon", item: "honey", note: "optional" },
        ],
      },
    ],
    steps: [
      "Cut the pineapple into small chunks.",
      "Peel the banana.",
      "Add the pineapple, banana, Greek yoghurt and water or coconut water to a blender.",
      "Add Plants & Pure Ginger Powder.",
      "Add ice and honey if desired.",
      "Blend until smooth.",
      "Serve immediately.",
    ],
    productUses: [
      { product: "Ginger powder", use: "Adds a gentle, warming ginger flavour that balances the sweet pineapple." },
    ],
  },
  {
    slug: "banana-cinnamon-oat-smoothie",
    title: "Banana & Cinnamon Oat Smoothie",
    category: "Smoothies & Desserts",
    photo: "banana-cinnamon-oat-smoothie.webp",
    intro: "A creamy, filling smoothie made with banana, oats and a warm cinnamon flavour.",
    prepTime: "5–10 minutes",
    cardTime: "5–10 min",
    ingredientGroups: [
      {
        items: [
          { qty: "1", item: "ripe banana" },
          { qty: "¼ cup", item: "rolled oats" },
          { qty: "1 cup", item: "milk" },
          { qty: "¼ cup", item: "Greek yoghurt" },
          { qty: "¼ teaspoon", product: "Cinnamon powder" },
          { qty: "1 teaspoon", item: "honey" },
          { qty: "As needed", item: "ice cubes" },
        ],
      },
    ],
    steps: [
      "Add the oats and milk to a blender.",
      "Add the banana and Greek yoghurt.",
      "Add Plants & Pure Cinnamon Powder and honey.",
      "Add ice cubes.",
      "Blend until creamy and smooth.",
      "Pour into a glass and serve.",
    ],
    productUses: [
      { product: "Cinnamon powder", use: "Gives the creamy banana and oat blend a warm, sweet spice." },
    ],
  },
  {
    slug: "cinnamon-honey-baked-apples",
    title: "Cinnamon & Honey Baked Apples",
    category: "Smoothies & Desserts",
    photo: "cinnamon-honey-baked-apples.webp",
    intro: "A simple, naturally sweet dessert featuring soft baked apples with honey and Plants & Pure Cinnamon Powder.",
    prepTime: "10 minutes",
    cookTime: "25–30 minutes baking",
    cardTime: "10 min + 25–30 min baking",
    ingredientGroups: [
      {
        items: [
          { qty: "3 medium", item: "apples" },
          { qty: "2 tablespoons", item: "honey" },
          { qty: "½ teaspoon", product: "Cinnamon powder" },
          { qty: "2 tablespoons", item: "chopped walnuts", note: "optional" },
          { qty: "¼ cup", item: "water" },
          { qty: "½ teaspoon", item: "vanilla extract", note: "optional" },
        ],
      },
    ],
    steps: [
      "Preheat the oven to 180°C.",
      "Wash the apples and cut them into halves or wedges.",
      "Arrange them in a baking dish.",
      "Mix the honey, Plants & Pure Cinnamon Powder, water and vanilla extract.",
      "Pour the mixture over the apples.",
      "Sprinkle with chopped walnuts if desired.",
      "Bake for approximately 25–30 minutes, or until tender.",
      "Allow to cool slightly before serving.",
    ],
    productUses: [
      { product: "Cinnamon powder", use: "Flavours the honey syrup and gives the baked apples their warm, sweet spice." },
    ],
  },
];

/** Category order, as shown on the homepage and the Recipes page. */
export const RECIPE_CATEGORIES: { id: "salads" | "main" | "desserts"; label: RecipeCategory }[] = [
  { id: "salads", label: "Salads" },
  { id: "main", label: "Main Course" },
  { id: "desserts", label: "Smoothies & Desserts" },
];

export function recipesIn(category: RecipeCategory): Recipe[] {
  return RECIPES.filter((r) => r.category === category);
}

export const SALADS = recipesIn("Salads");
export const MAIN_COURSE = recipesIn("Main Course");
export const SMOOTHIES_AND_DESSERTS = recipesIn("Smoothies & Desserts");

export function getRecipe(slug: string): Recipe | undefined {
  return RECIPES.find((r) => r.slug === slug);
}

/**
 * Neighbouring recipes within the same category; wraps around. `prev` and `next` are the same
 * recipe in a two-recipe category, and the page then shows a single link.
 */
export function recipeNeighbours(slug: string): { prev: Recipe; next: Recipe } | undefined {
  const recipe = getRecipe(slug);
  if (!recipe) return undefined;
  const list = recipesIn(recipe.category);
  const i = list.findIndex((r) => r.slug === slug);
  const prev = list[(i - 1 + list.length) % list.length];
  const next = list[(i + 1) % list.length];
  return prev && next ? { prev, next } : undefined;
}

/** The text of an ingredient line: its own name, or the full product name for a product line. */
export function ingredientLabel(i: RecipeIngredient): string {
  return i.item ?? (i.product ? productName(i.product) : "");
}
