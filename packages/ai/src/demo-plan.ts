import type { OnboardingPayload } from "@weektable/shared";
import type { PlannedMeal, WeeklyMealPlan } from "./schemas/meal-plan.js";
import { MEAL_BANK, type MealBankEntry } from "./meal-bank.js";
import { mealContainsAllergen } from "./allergen-filter.js";
import { hashString, mulberry32 } from "./rng.js";
import { estimateIngredientCents } from "./pricing.js";

type Prefs = Partial<OnboardingPayload> | undefined;
type BankMealType = "breakfast" | "lunch" | "dinner";

const BREAKFAST_PATTERN = [0, 0, 1, 1, 2, 2, 0];
const LUNCH_PATTERN = [0, 0, 1, 1, 2, 2, 3];
const DISTINCT: Record<BankMealType, number> = {
  breakfast: 3,
  lunch: 4,
  dinner: 7,
};

/** Sum of deterministic price estimates for a meal's ingredients. */
export function mealTotalCents(
  meal: Pick<PlannedMeal, "ingredients">,
): number {
  return meal.ingredients.reduce(
    (sum, i) => sum + estimateIngredientCents(i.name, i.quantity, i.unit),
    0,
  );
}

function bannedTerms(prefs: Prefs, extra?: string[]): string[] {
  return [
    ...(prefs?.allergies ?? []),
    ...(prefs?.dislikedIngredients ?? []),
    ...(extra ?? []),
  ];
}

function isBlocked(meal: MealBankEntry | PlannedMeal, banned: string[]): boolean {
  return banned.length > 0 && mealContainsAllergen(meal, banned);
}

function totalMin(m: { prepMin: number; cookMin: number }): number {
  return m.prepMin + m.cookMin;
}

/** Allergen-light last resorts, sanitized against banned terms at use time. */
const SAFE_FALLBACKS: Record<PlannedMeal["mealType"], MealBankEntry> = {
  breakfast: {
    mealType: "breakfast", title: "Warm Honey Oats", cuisine: "American",
    tags: ["budget", "fast", "vegetarian"], prepMin: 5, cookMin: 5, servings: 2,
    nutrition: { calories: 300, proteinG: 8, carbsG: 58, fatG: 5 },
    ingredients: [
      { name: "oats", quantity: 1, unit: "cup" },
      { name: "banana", quantity: 1, unit: "whole" },
      { name: "honey", quantity: 1, unit: "tbsp" },
    ],
    instructions: ["Simmer oats in water until creamy.", "Slice banana on top.", "Finish with honey."],
  },
  lunch: {
    mealType: "lunch", title: "Garlic Rice & Greens Bowl", cuisine: "American",
    tags: ["budget", "vegetarian"], prepMin: 5, cookMin: 20, servings: 2,
    nutrition: { calories: 380, proteinG: 8, carbsG: 62, fatG: 10 },
    ingredients: [
      { name: "rice", quantity: 1, unit: "cup" },
      { name: "spinach", quantity: 2, unit: "cups" },
      { name: "olive oil", quantity: 1, unit: "tbsp" },
      { name: "garlic", quantity: 2, unit: "cloves" },
    ],
    instructions: ["Cook rice.", "Sauté garlic in oil and wilt spinach.", "Serve greens over rice."],
  },
  dinner: {
    mealType: "dinner", title: "Roasted Potato & Green Bean Plate", cuisine: "American",
    tags: ["budget", "vegetarian"], prepMin: 10, cookMin: 30, servings: 2,
    nutrition: { calories: 420, proteinG: 9, carbsG: 66, fatG: 14 },
    ingredients: [
      { name: "potato", quantity: 3, unit: "whole" },
      { name: "green beans", quantity: 2, unit: "cups" },
      { name: "olive oil", quantity: 2, unit: "tbsp" },
      { name: "garlic", quantity: 2, unit: "cloves" },
    ],
    instructions: ["Toss potatoes and green beans with oil and garlic.", "Roast until browned.", "Season and serve."],
  },
  snack: {
    mealType: "snack", title: "Fruit & Yogurt Cups", cuisine: "American",
    tags: ["fast", "vegetarian"], prepMin: 5, cookMin: 0, servings: 2,
    nutrition: { calories: 320, proteinG: 18, carbsG: 52, fatG: 6 },
    ingredients: [
      { name: "banana", quantity: 1, unit: "whole" },
      { name: "greek yogurt", quantity: 1, unit: "cup" },
      { name: "honey", quantity: 1, unit: "tbsp" },
    ],
    instructions: ["Slice the banana.", "Spoon yogurt into two cups and top with banana.", "Drizzle with honey and serve."],
  },
};

/** Neutral filler ingredients used only if a fallback's own ingredients are all banned. */
const NEUTRAL_INGREDIENTS: PlannedMeal["ingredients"] = [
  { name: "mixed greens", quantity: 2, unit: "cups" },
  { name: "rice", quantity: 1, unit: "cup" },
  { name: "potato", quantity: 1, unit: "whole" },
  { name: "olive oil", quantity: 1, unit: "tbsp" },
  { name: "oats", quantity: 1, unit: "cup" },
];

/** Food-free titles used when a fallback's own title matches a banned term. */
const NEUTRAL_TITLES: Record<PlannedMeal["mealType"], string> = {
  breakfast: "Simple Morning Plate",
  lunch: "Simple Midday Plate",
  dinner: "Simple Evening Plate",
  snack: "Simple Snack Plate",
};

/** Same normalization as mealContainsAllergen: empty/whitespace entries never match. */
function notBanned(text: string, banned: string[]): boolean {
  const n = text.toLowerCase();
  return !banned
    .map((b) => b.trim().toLowerCase())
    .filter(Boolean)
    .some((b) => n.includes(b));
}

/**
 * Allergen-safe last resort for when the bank has no eligible meal of a
 * type. Guarantees the returned meal never names a banned term in its
 * title, ingredients, or instructions — allergen/dislike filtering is never
 * relaxed, even on this path. Throws rather than ever returning an unsafe
 * meal.
 */
function sanitizedFallback(
  type: PlannedMeal["mealType"],
  banned: string[],
): MealBankEntry {
  const base = SAFE_FALLBACKS[type];
  const kept = base.ingredients.filter((i) => notBanned(i.name, banned));
  const ingredients =
    kept.length > 0
      ? kept
      : NEUTRAL_INGREDIENTS.filter((i) => notBanned(i.name, banned)).slice(
          0,
          3,
        );

  let candidate: MealBankEntry = { ...base, ingredients };
  if (mealContainsAllergen(candidate, banned)) {
    candidate = { ...candidate, title: NEUTRAL_TITLES[type] };
  }

  // Ingredient-less or still-flagged after every substitution: refuse to
  // serve rather than risk (or fake) an allergen-safe meal.
  if (ingredients.length === 0 || mealContainsAllergen(candidate, banned)) {
    throw new Error("No allergen-safe fallback meal available");
  }

  // Base instructions narrate the base recipe, and mealContainsAllergen
  // does not inspect instructions. If the meal was altered in any way, or a
  // base step itself names a banned term, regenerate neutral steps from the
  // final (already-safe) ingredient list; otherwise keep the originals.
  const altered =
    kept.length !== base.ingredients.length ||
    candidate.title !== base.title ||
    base.instructions.some((s) => !notBanned(s, banned));
  if (altered) {
    candidate = {
      ...candidate,
      instructions: [
        `Combine ${ingredients.map((i) => i.name).join(", ")}.`,
        "Season simply and plate.",
        "Serve fresh.",
      ],
    };
  }
  return candidate;
}

function eligible(
  type: BankMealType,
  banned: string[],
  maxCookMinutes: number | undefined,
  respectTime: boolean,
): MealBankEntry[] {
  return MEAL_BANK.filter((m) => m.mealType === type)
    .filter((m) => !isBlocked(m, banned))
    .filter(
      (m) => !respectTime || !maxCookMinutes || totalMin(m) <= maxCookMinutes,
    );
}

const GOAL_TAG: Record<string, string> = {
  budget: "budget",
  time: "fast",
  macros: "high_protein",
  family_ease: "family",
};

function weightOf(entry: MealBankEntry, prefs: Prefs): number {
  let w = 1;
  for (const g of prefs?.goals ?? []) {
    const tag = GOAL_TAG[g];
    if (tag && (entry.tags as string[]).includes(tag)) w += 2;
  }
  const cuisines = (prefs?.cuisines ?? []).map((c) => c.trim().toLowerCase());
  if (cuisines.includes(entry.cuisine.toLowerCase())) w += 1.5;
  return w;
}

/** Weighted sampling without replacement using the provided rng. */
function pickWeighted(
  pool: MealBankEntry[],
  count: number,
  rng: () => number,
  prefs: Prefs,
): MealBankEntry[] {
  const remaining = [...pool];
  const picked: MealBankEntry[] = [];
  while (picked.length < count && remaining.length > 0) {
    const total = remaining.reduce((s, m) => s + weightOf(m, prefs), 0);
    let roll = rng() * total;
    let idx = remaining.length - 1;
    for (let i = 0; i < remaining.length; i++) {
      roll -= weightOf(remaining[i], prefs);
      if (roll <= 0) {
        idx = i;
        break;
      }
    }
    picked.push(remaining.splice(idx, 1)[0]);
  }
  return picked;
}

/** Time relaxes when the pool is short; allergens/dislikes never do. */
function pickForType(
  type: BankMealType,
  prefs: Prefs,
  rng: () => number,
): MealBankEntry[] {
  const banned = bannedTerms(prefs);
  let pool = eligible(type, banned, prefs?.maxCookMinutes, true);
  if (pool.length < DISTINCT[type]) {
    pool = eligible(type, banned, prefs?.maxCookMinutes, false);
  }
  if (pool.length === 0) return [sanitizedFallback(type, banned)];
  return pickWeighted(pool, DISTINCT[type], rng, prefs);
}

function scaleMeal(entry: MealBankEntry, prefs: Prefs): PlannedMeal {
  const householdSize = Math.max(1, prefs?.householdSize ?? 2);
  const factor = householdSize / 2;
  const { cuisine: _c, tags: _t, ...meal } = entry;
  return {
    ...meal,
    servings: householdSize,
    ingredients: meal.ingredients.map((i) => ({
      ...i,
      quantity: Math.round(i.quantity * factor * 10) / 10,
    })),
  };
}

function summarize(prefs: Prefs, dinners: MealBankEntry[]): string {
  const counts = new Map<string, number>();
  for (const d of dinners) counts.set(d.cuisine, (counts.get(d.cuisine) ?? 0) + 1);
  const dominant =
    [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Comfort";
  const maxMin = Math.max(...dinners.map(totalMin));
  const bits = [
    `${dominant}-leaning dinners`,
    `nothing over ${maxMin} minutes`,
  ];
  if (prefs?.goals?.includes("budget")) bits.push("budget-aware picks");
  if (prefs?.goals?.includes("macros")) {
    const avg = Math.round(
      dinners.reduce((s, d) => s + d.nutrition.proteinG, 0) / dinners.length,
    );
    bits.push(`~${avg}g protein at dinner`);
  }
  const name = prefs?.displayName ? ` for ${prefs.displayName}` : "";
  return `Your week${name}, set: ${bits.join(" · ")}.`;
}

/**
 * Seeded, persona-aware demo week. Same preferences + seed → same plan.
 * Callers that want variety pass a fresh seed (the API route does).
 */
export function buildDemoWeeklyPlan(
  preferences?: Partial<OnboardingPayload>,
  seed?: number,
): WeeklyMealPlan {
  const rng = mulberry32(
    seed ?? hashString(JSON.stringify(preferences ?? {})),
  );
  const breakfasts = pickForType("breakfast", preferences, rng);
  const lunches = pickForType("lunch", preferences, rng);
  const dinners = pickForType("dinner", preferences, rng);

  const days = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    meals: [
      scaleMeal(
        breakfasts[BREAKFAST_PATTERN[dayOfWeek] % breakfasts.length],
        preferences,
      ),
      scaleMeal(
        lunches[LUNCH_PATTERN[dayOfWeek] % lunches.length],
        preferences,
      ),
      scaleMeal(dinners[dayOfWeek % dinners.length], preferences),
    ],
  }));

  return { weekSummary: summarize(preferences, dinners), days };
}

export interface VariationOptions {
  currentMeal?: PlannedMeal;
  excludeTitles?: string[];
  allergies?: string[];
  dislikedIngredients?: string[];
  seed?: number;
  householdSize?: number;
}

/**
 * Bank-based replacement that honors the variation contract:
 * cheaper → lower estimated cost, faster → less total time,
 * higher_protein → more protein; swap → seeded random. Matches the current
 * meal's type and never violates allergies/dislikes.
 */
export function buildDemoMealVariation(
  currentMealTitle: string,
  variation: "cheaper" | "faster" | "higher_protein" | "swap",
  opts: VariationOptions = {},
): PlannedMeal {
  const type = opts.currentMeal?.mealType ?? "dinner";
  const banned = [
    ...(opts.allergies ?? []),
    ...(opts.dislikedIngredients ?? []),
  ];
  const exclude = new Set([currentMealTitle, ...(opts.excludeTitles ?? [])]);
  const rng = mulberry32(
    opts.seed ?? hashString(`${currentMealTitle}:${variation}`),
  );

  let candidates = MEAL_BANK.filter(
    (m) =>
      m.mealType === type && !exclude.has(m.title) && !isBlocked(m, banned),
  );
  if (candidates.length === 0) {
    candidates = [sanitizedFallback(type, banned)];
  }

  const current = opts.currentMeal;
  let chosen: MealBankEntry;
  if (variation === "cheaper") {
    const sorted = [...candidates].sort(
      (a, b) => mealTotalCents(a) - mealTotalCents(b),
    );
    chosen = current
      ? (sorted.find((m) => mealTotalCents(m) < mealTotalCents(current)) ??
        sorted[0])
      : sorted[0];
  } else if (variation === "faster") {
    const sorted = [...candidates].sort((a, b) => totalMin(a) - totalMin(b));
    chosen = current
      ? (sorted.find((m) => totalMin(m) < totalMin(current)) ?? sorted[0])
      : sorted[0];
  } else if (variation === "higher_protein") {
    const sorted = [...candidates].sort(
      (a, b) => b.nutrition.proteinG - a.nutrition.proteinG,
    );
    chosen = current
      ? (sorted.find(
          (m) => m.nutrition.proteinG > current.nutrition.proteinG,
        ) ?? sorted[0])
      : sorted[0];
  } else {
    chosen = candidates[Math.floor(rng() * candidates.length)];
  }

  return scaleMeal(chosen, {
    householdSize: opts.householdSize ?? opts.currentMeal?.servings ?? 2,
  });
}
