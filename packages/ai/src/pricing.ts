import { guessStoreSection } from "./store-section.js";
import { hashString } from "./rng.js";

interface PriceRule {
  /** substring matched against the lowercased ingredient name */
  match: string;
  /** cents per 1 unit, keyed by unit string */
  cents: Record<string, number>;
}

/** Longest match wins, so "chicken breast" beats "chicken". */
const PRICE_RULES: PriceRule[] = [
  { match: "chicken breast", cents: { oz: 31, lb: 499 } },
  { match: "chicken thighs", cents: { oz: 25, lb: 399 } },
  { match: "ground turkey", cents: { lb: 549, oz: 34 } },
  { match: "ground beef", cents: { lb: 599, oz: 37 } },
  { match: "beef sirloin", cents: { oz: 56, lb: 899 } },
  { match: "pork chops", cents: { oz: 37, lb: 599 } },
  { match: "bacon", cents: { slices: 42, slice: 42, oz: 50 } },
  { match: "smoked salmon", cents: { oz: 112 } },
  { match: "salmon", cents: { oz: 75, lb: 1199 } },
  { match: "cod", cents: { oz: 62, lb: 999 } },
  { match: "shrimp", cents: { oz: 68, lb: 1099 } },
  { match: "tuna", cents: { can: 129, oz: 33 } },
  { match: "tofu", cents: { oz: 15, block: 250 } },
  { match: "egg", cents: { whole: 30, large: 30 } },
  { match: "greek yogurt", cents: { cup: 110 } },
  { match: "cream cheese", cents: { oz: 25, tbsp: 13 } },
  { match: "cream", cents: { cup: 180, tbsp: 12 } },
  { match: "milk", cents: { cup: 30 } },
  { match: "butter", cents: { tbsp: 12 } },
  { match: "cheddar cheese", cents: { cup: 220, oz: 55 } },
  { match: "mozzarella", cents: { cup: 240, oz: 60 } },
  { match: "parmesan", cents: { cup: 280, tbsp: 20 } },
  { match: "ricotta", cents: { cup: 190 } },
  { match: "feta", cents: { cup: 260 } },
  { match: "arborio rice", cents: { cup: 90 } },
  { match: "rice", cents: { cup: 40 } },
  { match: "quinoa", cents: { cup: 120 } },
  { match: "pasta", cents: { oz: 9, lb: 149 } },
  { match: "noodle", cents: { oz: 11 } },
  { match: "oat", cents: { cup: 30 } },
  { match: "flour", cents: { cup: 20 } },
  { match: "bagel", cents: { whole: 75 } },
  { match: "tortilla", cents: { pieces: 35, whole: 35 } },
  { match: "pita", cents: { whole: 60 } },
  { match: "bread", cents: { slices: 20, slice: 20, loaf: 300 } },
  { match: "granola", cents: { cup: 90 } },
  { match: "olive oil", cents: { tbsp: 12 } },
  { match: "soy sauce", cents: { tbsp: 6 } },
  { match: "teriyaki sauce", cents: { tbsp: 10 } },
  { match: "bbq sauce", cents: { tbsp: 9 } },
  { match: "peanut butter", cents: { tbsp: 14 } },
  { match: "honey", cents: { tbsp: 15 } },
  { match: "maple syrup", cents: { tbsp: 25 } },
  { match: "marinara", cents: { cup: 130 } },
  { match: "salsa", cents: { cup: 140 } },
  { match: "coconut milk", cents: { can: 189 } },
  { match: "broth", cents: { cup: 35 } },
  { match: "black beans", cents: { can: 99 } },
  { match: "kidney beans", cents: { can: 99 } },
  { match: "chickpea", cents: { can: 109 } },
  { match: "lentil", cents: { cup: 60 } },
  { match: "corn", cents: { cup: 70 } },
  { match: "edamame", cents: { cup: 150 } },
  { match: "avocado", cents: { whole: 125 } },
  { match: "banana", cents: { whole: 25 } },
  { match: "blueberr", cents: { cup: 320 } },
  { match: "berr", cents: { cup: 300 } },
  { match: "spinach", cents: { cups: 75, cup: 75 } },
  { match: "broccoli", cents: { cups: 90, cup: 90 } },
  { match: "romaine", cents: { cups: 60, cup: 60, head: 180 } },
  { match: "lettuce", cents: { cups: 60, cup: 60, head: 180 } },
  { match: "coleslaw mix", cents: { cup: 80 } },
  { match: "tomato", cents: { whole: 60 } },
  { match: "onion", cents: { whole: 60 } },
  { match: "garlic", cents: { cloves: 8, clove: 8, whole: 50 } },
  { match: "ginger", cents: { tbsp: 20 } },
  { match: "lemon", cents: { whole: 50 } },
  { match: "lime", cents: { whole: 40 } },
  { match: "cucumber", cents: { whole: 80 } },
  { match: "carrot", cents: { whole: 20, cup: 60 } },
  { match: "celery", cents: { stalk: 15, stalks: 15, cup: 45 } },
  { match: "bell pepper", cents: { whole: 90 } },
  { match: "mushroom", cents: { cup: 110 } },
  { match: "zucchini", cents: { whole: 70 } },
  { match: "sweet potato", cents: { whole: 80 } },
  { match: "potato", cents: { whole: 50 } },
  { match: "green beans", cents: { cups: 120, cup: 120 } },
];

const SECTION_FALLBACK_CENTS: Record<string, number> = {
  produce: 120,
  dairy: 220,
  meat: 450,
  seafood: 700,
  bakery: 250,
  frozen: 350,
  pantry: 180,
  beverages: 300,
  other: 200,
};

const MIN_CENTS = 25;
const MAX_CENTS = 2500;

function clamp(v: number): number {
  return Math.min(MAX_CENTS, Math.max(MIN_CENTS, Math.round(v)));
}

/** Deterministic price estimate in cents. Same inputs → same output. */
export function estimateIngredientCents(
  name: string,
  quantity: number,
  unit: string,
): number {
  const n = name.trim().toLowerCase();
  const u = unit.trim().toLowerCase();
  const qty = quantity > 0 ? quantity : 1;

  let best: PriceRule | undefined;
  for (const rule of PRICE_RULES) {
    if (n.includes(rule.match)) {
      if (!best || rule.match.length > best.match.length) best = rule;
    }
  }

  if (best) {
    const perUnit = best.cents[u];
    if (perUnit !== undefined) return clamp(perUnit * qty);
    // Known ingredient, unknown unit: use the rule's first price with damped qty.
    const first = Object.values(best.cents)[0];
    return clamp(first * Math.min(4, Math.max(0.5, Math.sqrt(qty))));
  }

  // Unknown ingredient: section base ± stable jitter, damped by quantity.
  const base = SECTION_FALLBACK_CENTS[guessStoreSection(n)] ?? 200;
  const jitter = 0.85 + (hashString(n) % 31) / 100; // 0.85–1.15
  const damp = Math.min(4, Math.max(0.05, Math.sqrt(qty) * 0.25));
  return clamp(base * jitter * damp);
}
