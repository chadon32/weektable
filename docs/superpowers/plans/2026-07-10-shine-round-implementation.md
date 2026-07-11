# Weektable Shine Round Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the P0+P1 demo into a showable, premium-feeling product: fix quota/pricing/swap-rebuild bugs, add a persona-aware 32-meal demo bank with seeded variety, add generation overlay, Pantry page, five-tab nav, Free history limit, and an editorial visual pass.

**Architecture:** All logic changes live in `@weektable/shared` (limits), `@weektable/ai` (rng, pricing, meal bank, demo generation), and `apps/web` (demo store, API routes, pages). Demo mode remains default; the Gemini provider path is untouched except optional new input fields it ignores.

**Tech Stack:** Next.js 15 App Router, TypeScript, Tailwind CSS 4, Vitest, pnpm workspaces, `next/font` (Fraunces).

**Spec:** `docs/superpowers/specs/2026-07-10-shine-round-design.md`

## Global Constraints

- Product name in UI copy: **Weektable**.
- Demo mode must work with **no API keys**; no live AI calls in tests (demo provider only).
- Free limits (server-enforced): **1 weekly plan / week**, **3 swaps / week**, history last **2** plans, pantry cap **30** items.
- Allergen/dislike filtering is **never relaxed**; cook-time filtering may relax only when the candidate pool is too small.
- Nutrition copy says **estimates**, never medical advice.
- No `Math.random()` in pricing or meal selection — seeded/deterministic only.
- `@weektable/shared` and `@weektable/ai` are compiled packages: after editing them run `pnpm --filter @weektable/shared build` and/or `pnpm --filter @weektable/ai build` **before** running `apps/web` tests or dev server, or the web app will see stale `dist/`.
- ESM packages use `.js` extensions in relative imports (e.g. `import { x } from "./rng.js"`).
- Commits: small, conventional (`feat:`, `fix:`, `chore:`, `test:`, `docs:`), all work on branch `feature/shine`.
- Windows dev box: commands below are PowerShell-safe (plain `pnpm …`; no bash-isms).

## File Structure (created/modified this round)

```
packages/shared/src/limits.ts            # + canAddPantryItem
packages/shared/src/limits.test.ts       # + pantry cap tests
packages/ai/src/rng.ts                   # NEW: hashString, mulberry32
packages/ai/src/rng.test.ts              # NEW
packages/ai/src/pricing.ts               # NEW: estimateIngredientCents
packages/ai/src/pricing.test.ts          # NEW
packages/ai/src/meal-bank.ts             # NEW: 32 meals + MealBankEntry
packages/ai/src/meal-bank.test.ts        # NEW: bank integrity
packages/ai/src/demo-plan.ts             # REWRITE: seeded persona-aware generation + variations
packages/ai/src/demo-plan.test.ts        # NEW: selection/safety/variation tests
packages/ai/src/provider.ts              # + seed, variation context fields
packages/ai/src/providers/demo.ts        # pass-through of new fields
packages/ai/src/index.ts                 # + exports (rng, pricing, meal-bank)
apps/web/lib/demo-store.ts               # + quotaWeekKey, normalizeQuotaWeek, buildShoppingItems merge
apps/web/lib/history.ts                  # NEW: splitPlansForTier
apps/web/tests/unit/demo-store.test.ts   # NEW
apps/web/tests/unit/history.test.ts      # NEW
apps/web/app/api/me/route.ts             # normalize quota + history split
apps/web/app/api/jobs/weekly-plan/route.ts   # normalize quota + seed
apps/web/app/api/jobs/meal-swap/route.ts     # normalize quota + variation context
apps/web/app/api/plans/[id]/route.ts     # history 403
apps/web/app/api/plans/[id]/list/route.ts    # history 403
apps/web/app/api/pantry/route.ts         # NEW: GET/POST/DELETE
apps/web/app/pantry/page.tsx             # NEW
apps/web/app/plans/latest/route.ts       # NEW: redirect
apps/web/app/plans/latest/list/route.ts  # NEW: redirect
apps/web/app/account/page.tsx            # NEW
apps/web/components/app-nav.tsx          # five tabs
apps/web/components/generation-overlay.tsx   # NEW
apps/web/components/plate-tile.tsx       # NEW
apps/web/components/chip-input.tsx       # NEW
apps/web/components/skeleton.tsx         # NEW
apps/web/app/layout.tsx                  # Fraunces font
apps/web/app/globals.css                 # tokens, display face, motion
apps/web/components/ui/button.tsx        # forest tokens
apps/web/components/ui/badge.tsx         # tone variants
apps/web/app/page.tsx                    # landing polish
apps/web/app/dashboard/page.tsx          # overlay, skeletons, locked rows, plate tiles
apps/web/app/onboarding/page.tsx         # chips + stepper
apps/web/app/plans/[id]/page.tsx         # 7-day board + plate tiles
apps/web/app/plans/[id]/list/page.tsx    # strike animation + skeleton
apps/web/app/recipes/[id]/page.tsx       # plate-tile header
README.md                                # new surfaces documented
```

---

### Task 1: Feature branch + pantry cap helper in shared limits

**Files:**
- Modify: `packages/shared/src/limits.ts`
- Test: `packages/shared/src/limits.test.ts`

**Interfaces:**
- Consumes: existing `FREE_LIMITS` (`pantryItems: 30`, `planHistory: 2`), `SubscriptionTier` from `./enums.js`.
- Produces: `canAddPantryItem(currentCount: number, tier: SubscriptionTier): boolean` — used by Task 8's pantry API. `FREE_LIMITS.planHistory` is consumed by Task 10 (no new constant; it already exists).

- [ ] **Step 1: Create the branch**

```powershell
git checkout -b feature/shine
```

- [ ] **Step 2: Write the failing test** — append to `packages/shared/src/limits.test.ts`:

```ts
import { canAddPantryItem } from "./limits.js";

describe("canAddPantryItem", () => {
  it("allows free under the cap", () => {
    expect(canAddPantryItem(0, "free")).toBe(true);
    expect(canAddPantryItem(29, "free")).toBe(true);
  });
  it("blocks free at the cap", () => {
    expect(canAddPantryItem(30, "free")).toBe(false);
    expect(canAddPantryItem(31, "free")).toBe(false);
  });
  it("always allows pro", () => {
    expect(canAddPantryItem(500, "pro")).toBe(true);
  });
});
```

(The file already imports `describe/it/expect` from vitest at the top; merge the import of `canAddPantryItem` into the existing `./limits.js` import line.)

- [ ] **Step 3: Run test to verify it fails**

Run: `pnpm --filter @weektable/shared test`
Expected: FAIL — `canAddPantryItem` is not exported.

- [ ] **Step 4: Implement** — append to `packages/shared/src/limits.ts`:

```ts
export function canAddPantryItem(
  currentCount: number,
  tier: SubscriptionTier,
): boolean {
  if (tier === "pro") return true;
  return currentCount < FREE_LIMITS.pantryItems;
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm --filter @weektable/shared test`
Expected: PASS (all shared tests).

- [ ] **Step 6: Build shared and commit**

```powershell
pnpm --filter @weektable/shared build
git add packages/shared/src/limits.ts packages/shared/src/limits.test.ts
git commit -m "feat(shared): canAddPantryItem free-cap helper"
```

---

### Task 2: Seeded RNG + deterministic ingredient pricing (`@weektable/ai`)

**Files:**
- Create: `packages/ai/src/rng.ts`, `packages/ai/src/rng.test.ts`
- Create: `packages/ai/src/pricing.ts`, `packages/ai/src/pricing.test.ts`
- Modify: `packages/ai/src/index.ts`

**Interfaces:**
- Consumes: `guessStoreSection(name: string): StoreSection` from `./store-section.js`.
- Produces:
  - `hashString(s: string): number` — deterministic uint32 from a string.
  - `mulberry32(seed: number): () => number` — seeded PRNG returning floats in [0,1).
  - `estimateIngredientCents(name: string, quantity: number, unit: string): number` — deterministic price in cents, clamped to [25, 2500].
  - Tasks 4, 5, 7 consume all three via `@weektable/ai` exports.

- [ ] **Step 1: Write failing rng test** — `packages/ai/src/rng.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { hashString, mulberry32 } from "./rng.js";

describe("hashString", () => {
  it("is deterministic and unsigned", () => {
    expect(hashString("weektable")).toBe(hashString("weektable"));
    expect(hashString("weektable")).toBeGreaterThanOrEqual(0);
    expect(hashString("a")).not.toBe(hashString("b"));
  });
});

describe("mulberry32", () => {
  it("same seed same sequence, different seed different sequence", () => {
    const a1 = mulberry32(42);
    const a2 = mulberry32(42);
    const b = mulberry32(43);
    const seqA1 = [a1(), a1(), a1()];
    const seqA2 = [a2(), a2(), a2()];
    const seqB = [b(), b(), b()];
    expect(seqA1).toEqual(seqA2);
    expect(seqA1).not.toEqual(seqB);
    for (const v of seqA1) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `pnpm --filter @weektable/ai test`
Expected: FAIL — cannot resolve `./rng.js`.

- [ ] **Step 3: Implement** — `packages/ai/src/rng.ts`:

```ts
/** FNV-1a 32-bit hash → unsigned int. Deterministic across runs. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Mulberry32 seeded PRNG; returns floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

- [ ] **Step 4: Write failing pricing test** — `packages/ai/src/pricing.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { estimateIngredientCents } from "./pricing.js";

describe("estimateIngredientCents", () => {
  it("prices known ingredients linearly per unit", () => {
    expect(estimateIngredientCents("chicken breast", 8, "oz")).toBe(248); // 31¢/oz
    expect(estimateIngredientCents("rice", 1, "cup")).toBe(40);
    expect(estimateIngredientCents("rice", 2, "cup")).toBe(80);
  });
  it("longest match wins (chicken breast ≠ chicken thighs)", () => {
    expect(estimateIngredientCents("chicken thighs", 8, "oz")).toBe(200); // 25¢/oz
  });
  it("is stable for unknown ingredients", () => {
    const a = estimateIngredientCents("dragonfruit salsa", 1, "cup");
    const b = estimateIngredientCents("dragonfruit salsa", 1, "cup");
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(25);
    expect(a).toBeLessThanOrEqual(2500);
  });
  it("clamps extremes", () => {
    expect(estimateIngredientCents("salmon", 1000, "oz")).toBe(2500);
    expect(estimateIngredientCents("salt", 0.1, "tsp")).toBe(25);
  });
  it("never uses Math.random (same value across many calls)", () => {
    const vals = new Set(
      Array.from({ length: 20 }, () =>
        estimateIngredientCents("mystery fruit", 3, "whole"),
      ),
    );
    expect(vals.size).toBe(1);
  });
});
```

- [ ] **Step 5: Run to verify failure**

Run: `pnpm --filter @weektable/ai test`
Expected: rng tests PASS, pricing FAIL — cannot resolve `./pricing.js`.

- [ ] **Step 6: Implement** — `packages/ai/src/pricing.ts`:

```ts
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
  const damp = Math.min(4, Math.max(0.5, Math.sqrt(qty)));
  return clamp(base * jitter * damp);
}
```

- [ ] **Step 7: Export from the package** — `packages/ai/src/index.ts` becomes:

```ts
export * from "./schemas/meal-plan.js";
export * from "./allergen-filter.js";
export * from "./store-section.js";
export * from "./provider.js";
export * from "./demo-plan.js";
export * from "./prompts/meal-planner.js";
export * from "./rng.js";
export * from "./pricing.js";
```

- [ ] **Step 8: Run tests to verify they pass**

Run: `pnpm --filter @weektable/ai test`
Expected: PASS (rng + pricing + existing allergen/store-section tests).

- [ ] **Step 9: Build and commit**

```powershell
pnpm --filter @weektable/ai build
git add packages/ai/src/rng.ts packages/ai/src/rng.test.ts packages/ai/src/pricing.ts packages/ai/src/pricing.test.ts packages/ai/src/index.ts
git commit -m "feat(ai): seeded rng + deterministic ingredient pricing"
```

---

### Task 3: Demo meal bank (32 meals, data-only)

**Files:**
- Create: `packages/ai/src/meal-bank.ts`
- Test: `packages/ai/src/meal-bank.test.ts`

**Interfaces:**
- Consumes: `PlannedMeal` type from `./schemas/meal-plan.js`.
- Produces: `MealTag`, `MealBankEntry` (a `PlannedMeal` + `cuisine: string` + `tags: MealTag[]`), and `MEAL_BANK: MealBankEntry[]`. All entries are authored for **2 servings**. Tasks 4–5 consume `MEAL_BANK`.

- [ ] **Step 1: Write the failing integrity test** — `packages/ai/src/meal-bank.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { MEAL_BANK } from "./meal-bank.js";

const byType = (t: string) => MEAL_BANK.filter((m) => m.mealType === t);
const totalMin = (m: { prepMin: number; cookMin: number }) =>
  m.prepMin + m.cookMin;

describe("MEAL_BANK integrity", () => {
  it("has enough meals per type", () => {
    expect(byType("breakfast").length).toBeGreaterThanOrEqual(8);
    expect(byType("lunch").length).toBeGreaterThanOrEqual(10);
    expect(byType("dinner").length).toBeGreaterThanOrEqual(14);
  });
  it("titles are unique and non-empty", () => {
    const titles = MEAL_BANK.map((m) => m.title);
    expect(new Set(titles).size).toBe(titles.length);
    for (const t of titles) expect(t.length).toBeGreaterThan(3);
  });
  it("every entry is complete and 2-serving based", () => {
    for (const m of MEAL_BANK) {
      expect(m.servings).toBe(2);
      expect(m.instructions.length).toBeGreaterThanOrEqual(3);
      expect(m.ingredients.length).toBeGreaterThanOrEqual(3);
      expect(m.nutrition.calories).toBeGreaterThan(0);
      expect(m.cuisine.length).toBeGreaterThan(0);
      expect(m.tags.length).toBeGreaterThanOrEqual(1);
      for (const ing of m.ingredients) {
        expect(ing.quantity).toBeGreaterThan(0);
        expect(ing.unit.length).toBeGreaterThan(0);
      }
    }
  });
  it("supports week patterns under a 30-minute cap", () => {
    expect(
      byType("breakfast").filter((m) => totalMin(m) <= 30).length,
    ).toBeGreaterThanOrEqual(3);
    expect(
      byType("lunch").filter((m) => totalMin(m) <= 30).length,
    ).toBeGreaterThanOrEqual(4);
    expect(
      byType("dinner").filter((m) => totalMin(m) <= 30).length,
    ).toBeGreaterThanOrEqual(7);
  });
  it("vegetarian-tagged meals contain no meat or seafood", () => {
    const banned =
      /(chicken|beef|pork|turkey|bacon|sausage|lamb|salmon|shrimp|fish|tuna|cod)/i;
    for (const m of MEAL_BANK.filter((x) => x.tags.includes("vegetarian"))) {
      for (const ing of m.ingredients) {
        expect(ing.name).not.toMatch(banned);
      }
    }
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `pnpm --filter @weektable/ai test`
Expected: FAIL — cannot resolve `./meal-bank.js`.

- [ ] **Step 3: Author the bank** — `packages/ai/src/meal-bank.ts`. Complete file (units must stay aligned with Task 2's price table: `oz`, `lb`, `cup`, `cups`, `whole`, `can`, `tbsp`, `tsp`, `cloves`, `slices`, `pieces`, `stalk`):

```ts
import type { PlannedMeal } from "./schemas/meal-plan.js";

export type MealTag =
  | "budget"
  | "fast"
  | "high_protein"
  | "family"
  | "vegetarian";

export interface MealBankEntry extends PlannedMeal {
  cuisine: string;
  tags: MealTag[];
}

const e = (
  mealType: PlannedMeal["mealType"],
  title: string,
  cuisine: string,
  tags: MealTag[],
  prepMin: number,
  cookMin: number,
  nutrition: PlannedMeal["nutrition"],
  ingredients: PlannedMeal["ingredients"],
  instructions: string[],
): MealBankEntry => ({
  mealType,
  title,
  cuisine,
  tags,
  prepMin,
  cookMin,
  servings: 2,
  nutrition,
  ingredients,
  instructions,
});

export const MEAL_BANK: MealBankEntry[] = [
  // ---------- Breakfasts (8) ----------
  e("breakfast", "Greek Yogurt Berry Parfaits", "American", ["fast", "high_protein", "vegetarian"], 5, 0,
    { calories: 320, proteinG: 20, carbsG: 38, fatG: 8 },
    [
      { name: "greek yogurt", quantity: 2, unit: "cup" },
      { name: "berries", quantity: 1, unit: "cup" },
      { name: "granola", quantity: 0.5, unit: "cup" },
      { name: "honey", quantity: 1, unit: "tbsp" },
    ],
    ["Layer yogurt, berries, and granola in two glasses.", "Drizzle with honey.", "Serve immediately so the granola stays crisp."]),
  e("breakfast", "Garden Veggie Frittata", "Italian", ["high_protein", "vegetarian", "budget"], 10, 15,
    { calories: 340, proteinG: 24, carbsG: 10, fatG: 22 },
    [
      { name: "egg", quantity: 6, unit: "whole" },
      { name: "spinach", quantity: 2, unit: "cups" },
      { name: "bell pepper", quantity: 1, unit: "whole" },
      { name: "onion", quantity: 0.5, unit: "whole" },
      { name: "cheddar cheese", quantity: 0.5, unit: "cup" },
    ],
    ["Sauté onion and pepper until soft, add spinach to wilt.", "Whisk eggs, pour over vegetables, top with cheddar.", "Cook covered on low until just set, then slice."]),
  e("breakfast", "Peanut Butter Banana Overnight Oats", "American", ["budget", "fast", "vegetarian"], 10, 0,
    { calories: 420, proteinG: 14, carbsG: 62, fatG: 14 },
    [
      { name: "oats", quantity: 1, unit: "cup" },
      { name: "milk", quantity: 1, unit: "cup" },
      { name: "banana", quantity: 1, unit: "whole" },
      { name: "peanut butter", quantity: 2, unit: "tbsp" },
      { name: "honey", quantity: 1, unit: "tbsp" },
    ],
    ["Stir oats, milk, peanut butter, and honey in two jars.", "Refrigerate overnight.", "Top with sliced banana before serving."]),
  e("breakfast", "Breakfast Burritos", "Mexican", ["family", "high_protein"], 10, 10,
    { calories: 480, proteinG: 26, carbsG: 42, fatG: 22 },
    [
      { name: "egg", quantity: 4, unit: "whole" },
      { name: "tortilla", quantity: 2, unit: "pieces" },
      { name: "black beans", quantity: 0.5, unit: "can" },
      { name: "cheddar cheese", quantity: 0.5, unit: "cup" },
      { name: "salsa", quantity: 0.25, unit: "cup" },
    ],
    ["Scramble the eggs until just set.", "Warm tortillas and beans.", "Fill tortillas with eggs, beans, cheese, and salsa; roll tightly."]),
  e("breakfast", "Avocado Toast with Jammy Eggs", "American", ["fast", "vegetarian"], 5, 8,
    { calories: 380, proteinG: 16, carbsG: 32, fatG: 22 },
    [
      { name: "bread", quantity: 2, unit: "slices" },
      { name: "avocado", quantity: 1, unit: "whole" },
      { name: "egg", quantity: 2, unit: "whole" },
      { name: "lemon", quantity: 0.25, unit: "whole" },
    ],
    ["Boil eggs for 7 minutes, then peel and halve.", "Toast bread and mash avocado on top with lemon and salt.", "Top with eggs and cracked pepper."]),
  e("breakfast", "Blueberry Oat Pancakes", "American", ["family", "vegetarian"], 10, 15,
    { calories: 460, proteinG: 12, carbsG: 78, fatG: 10 },
    [
      { name: "flour", quantity: 1, unit: "cup" },
      { name: "oats", quantity: 0.5, unit: "cup" },
      { name: "blueberries", quantity: 1, unit: "cup" },
      { name: "egg", quantity: 1, unit: "whole" },
      { name: "milk", quantity: 1, unit: "cup" },
      { name: "maple syrup", quantity: 2, unit: "tbsp" },
    ],
    ["Whisk flour, oats, egg, and milk into a batter.", "Fold in blueberries.", "Cook pancakes on a greased griddle; serve with maple syrup."]),
  e("breakfast", "Smoked Salmon Bagels", "American", ["fast", "high_protein"], 10, 0,
    { calories: 430, proteinG: 24, carbsG: 46, fatG: 16 },
    [
      { name: "bagel", quantity: 2, unit: "whole" },
      { name: "smoked salmon", quantity: 4, unit: "oz" },
      { name: "cream cheese", quantity: 3, unit: "tbsp" },
      { name: "cucumber", quantity: 0.5, unit: "whole" },
    ],
    ["Toast the bagels.", "Spread with cream cheese.", "Top with smoked salmon and thin cucumber ribbons."]),
  e("breakfast", "Tofu Veggie Scramble", "Asian", ["vegetarian", "high_protein", "fast"], 10, 10,
    { calories: 300, proteinG: 22, carbsG: 12, fatG: 18 },
    [
      { name: "tofu", quantity: 8, unit: "oz" },
      { name: "spinach", quantity: 2, unit: "cups" },
      { name: "mushroom", quantity: 1, unit: "cup" },
      { name: "soy sauce", quantity: 1, unit: "tbsp" },
      { name: "olive oil", quantity: 1, unit: "tbsp" },
    ],
    ["Crumble tofu into a hot oiled pan.", "Add mushrooms and cook until browned.", "Wilt in spinach, season with soy sauce, and serve."]),

  // ---------- Lunches (10) ----------
  e("lunch", "Lemon Herb Chicken Bowls", "American", ["high_protein"], 10, 20,
    { calories: 520, proteinG: 42, carbsG: 48, fatG: 14 },
    [
      { name: "chicken breast", quantity: 12, unit: "oz" },
      { name: "rice", quantity: 1, unit: "cup" },
      { name: "spinach", quantity: 2, unit: "cups" },
      { name: "lemon", quantity: 1, unit: "whole" },
      { name: "olive oil", quantity: 1, unit: "tbsp" },
    ],
    ["Cook rice.", "Sear seasoned chicken until cooked through; rest and slice.", "Assemble bowls with rice, spinach, chicken, lemon, and oil."]),
  e("lunch", "Thai Peanut Noodles", "Thai", ["budget", "vegetarian"], 15, 10,
    { calories: 540, proteinG: 16, carbsG: 70, fatG: 20 },
    [
      { name: "noodle", quantity: 8, unit: "oz" },
      { name: "peanut butter", quantity: 3, unit: "tbsp" },
      { name: "carrot", quantity: 1, unit: "whole" },
      { name: "cucumber", quantity: 0.5, unit: "whole" },
      { name: "soy sauce", quantity: 2, unit: "tbsp" },
      { name: "lime", quantity: 1, unit: "whole" },
    ],
    ["Boil noodles and rinse cool.", "Whisk peanut butter, soy sauce, and lime juice into a sauce.", "Toss noodles with sauce and shaved vegetables."]),
  e("lunch", "Caprese Sandwiches", "Italian", ["fast", "vegetarian"], 10, 0,
    { calories: 450, proteinG: 20, carbsG: 44, fatG: 22 },
    [
      { name: "bread", quantity: 4, unit: "slices" },
      { name: "mozzarella", quantity: 1, unit: "cup" },
      { name: "tomato", quantity: 2, unit: "whole" },
      { name: "basil", quantity: 0.25, unit: "cup" },
      { name: "olive oil", quantity: 1, unit: "tbsp" },
    ],
    ["Slice tomato and mozzarella.", "Layer on bread with basil.", "Drizzle with olive oil, season, and close sandwiches."]),
  e("lunch", "Chicken Caesar Wraps", "American", ["fast", "family"], 15, 5,
    { calories: 480, proteinG: 38, carbsG: 30, fatG: 22 },
    [
      { name: "tortilla", quantity: 2, unit: "pieces" },
      { name: "chicken breast", quantity: 8, unit: "oz" },
      { name: "romaine", quantity: 2, unit: "cups" },
      { name: "parmesan", quantity: 0.25, unit: "cup" },
      { name: "caesar dressing", quantity: 3, unit: "tbsp" },
    ],
    ["Sear chicken and slice into strips.", "Toss romaine with dressing and parmesan.", "Wrap the salad and chicken in warm tortillas."]),
  e("lunch", "Black Bean Quinoa Salad", "Mexican", ["budget", "vegetarian", "high_protein"], 10, 15,
    { calories: 510, proteinG: 18, carbsG: 72, fatG: 16 },
    [
      { name: "quinoa", quantity: 1, unit: "cup" },
      { name: "black beans", quantity: 1, unit: "can" },
      { name: "corn", quantity: 1, unit: "cup" },
      { name: "lime", quantity: 1, unit: "whole" },
      { name: "cilantro", quantity: 0.25, unit: "cup" },
      { name: "avocado", quantity: 1, unit: "whole" },
    ],
    ["Cook quinoa and cool slightly.", "Fold in rinsed beans, corn, and cilantro.", "Dress with lime and top with avocado."]),
  e("lunch", "Tuna Salad Pitas", "Mediterranean", ["fast", "budget", "high_protein"], 10, 0,
    { calories: 380, proteinG: 32, carbsG: 40, fatG: 8 },
    [
      { name: "tuna", quantity: 1, unit: "can" },
      { name: "pita", quantity: 2, unit: "whole" },
      { name: "celery", quantity: 2, unit: "stalk" },
      { name: "greek yogurt", quantity: 0.25, unit: "cup" },
      { name: "lemon", quantity: 0.5, unit: "whole" },
    ],
    ["Mix tuna with yogurt, chopped celery, and lemon.", "Season to taste.", "Stuff into halved pitas."]),
  e("lunch", "Shrimp Rice Bowls", "Asian", ["high_protein", "fast"], 10, 15,
    { calories: 470, proteinG: 38, carbsG: 52, fatG: 8 },
    [
      { name: "shrimp", quantity: 10, unit: "oz" },
      { name: "rice", quantity: 1, unit: "cup" },
      { name: "edamame", quantity: 1, unit: "cup" },
      { name: "cucumber", quantity: 0.5, unit: "whole" },
      { name: "soy sauce", quantity: 2, unit: "tbsp" },
    ],
    ["Cook rice.", "Sear shrimp until pink.", "Bowl up with edamame, cucumber, and soy sauce."]),
  e("lunch", "Turkey Avocado Clubs", "American", ["fast", "family"], 15, 0,
    { calories: 520, proteinG: 30, carbsG: 34, fatG: 28 },
    [
      { name: "bread", quantity: 4, unit: "slices" },
      { name: "deli turkey", quantity: 6, unit: "oz" },
      { name: "avocado", quantity: 1, unit: "whole" },
      { name: "bacon", quantity: 4, unit: "slices" },
      { name: "lettuce", quantity: 1, unit: "cup" },
      { name: "tomato", quantity: 1, unit: "whole" },
    ],
    ["Crisp the bacon.", "Toast bread and mash avocado onto it.", "Stack turkey, bacon, lettuce, and tomato; slice in half."]),
  e("lunch", "Lentil Soup with Crusty Bread", "Mediterranean", ["budget", "vegetarian"], 10, 25,
    { calories: 390, proteinG: 18, carbsG: 62, fatG: 6 },
    [
      { name: "lentil", quantity: 1, unit: "cup" },
      { name: "carrot", quantity: 2, unit: "whole" },
      { name: "onion", quantity: 1, unit: "whole" },
      { name: "celery", quantity: 2, unit: "stalk" },
      { name: "broth", quantity: 4, unit: "cup" },
      { name: "bread", quantity: 2, unit: "slices" },
    ],
    ["Sauté onion, carrot, and celery.", "Add lentils and broth; simmer until tender.", "Season and serve with toasted bread."]),
  e("lunch", "Chicken Burrito Bowls", "Mexican", ["family", "high_protein"], 15, 15,
    { calories: 560, proteinG: 40, carbsG: 56, fatG: 18 },
    [
      { name: "chicken thighs", quantity: 10, unit: "oz" },
      { name: "rice", quantity: 1, unit: "cup" },
      { name: "black beans", quantity: 1, unit: "can" },
      { name: "salsa", quantity: 0.5, unit: "cup" },
      { name: "cheddar cheese", quantity: 0.5, unit: "cup" },
      { name: "lime", quantity: 1, unit: "whole" },
    ],
    ["Cook rice.", "Sear seasoned chicken thighs and chop.", "Build bowls with beans, salsa, cheese, and lime."]),

  // ---------- Dinners (14) ----------
  e("dinner", "Sheet Pan Salmon & Broccoli", "American", ["high_protein", "fast"], 10, 20,
    { calories: 580, proteinG: 38, carbsG: 42, fatG: 22 },
    [
      { name: "salmon", quantity: 12, unit: "oz" },
      { name: "broccoli", quantity: 2, unit: "cups" },
      { name: "potato", quantity: 2, unit: "whole" },
      { name: "olive oil", quantity: 2, unit: "tbsp" },
      { name: "lemon", quantity: 1, unit: "whole" },
    ],
    ["Toss potatoes and broccoli with oil on a sheet pan; roast 10 minutes.", "Add salmon fillets and roast until flaky.", "Finish with lemon."]),
  e("dinner", "Turkey Taco Skillet", "Mexican", ["family", "budget", "fast"], 10, 15,
    { calories: 560, proteinG: 36, carbsG: 44, fatG: 24 },
    [
      { name: "ground turkey", quantity: 1, unit: "lb" },
      { name: "tortilla", quantity: 6, unit: "pieces" },
      { name: "tomato", quantity: 2, unit: "whole" },
      { name: "onion", quantity: 1, unit: "whole" },
      { name: "cheddar cheese", quantity: 0.5, unit: "cup" },
    ],
    ["Brown turkey with onion and taco seasoning.", "Stir in chopped tomato.", "Serve in warm tortillas topped with cheddar."]),
  e("dinner", "One-Pot Chicken Alfredo", "Italian", ["family"], 10, 20,
    { calories: 720, proteinG: 45, carbsG: 52, fatG: 34 },
    [
      { name: "chicken breast", quantity: 12, unit: "oz" },
      { name: "pasta", quantity: 8, unit: "oz" },
      { name: "cream", quantity: 1, unit: "cup" },
      { name: "parmesan", quantity: 0.5, unit: "cup" },
      { name: "garlic", quantity: 3, unit: "cloves" },
    ],
    ["Sear chicken pieces; set aside.", "Cook pasta in the same pot, then stir in cream, garlic, and parmesan.", "Return chicken and toss to coat."]),
  e("dinner", "Beef & Broccoli Stir-Fry", "Asian", ["high_protein", "fast"], 15, 15,
    { calories: 590, proteinG: 42, carbsG: 50, fatG: 20 },
    [
      { name: "beef sirloin", quantity: 12, unit: "oz" },
      { name: "broccoli", quantity: 3, unit: "cups" },
      { name: "rice", quantity: 1, unit: "cup" },
      { name: "soy sauce", quantity: 3, unit: "tbsp" },
      { name: "ginger", quantity: 1, unit: "tbsp" },
      { name: "garlic", quantity: 2, unit: "cloves" },
    ],
    ["Cook rice.", "Stir-fry sliced beef on high heat; set aside.", "Stir-fry broccoli with garlic and ginger, return beef with soy sauce."]),
  e("dinner", "Baked Ziti", "Italian", ["family", "budget"], 15, 30,
    { calories: 680, proteinG: 34, carbsG: 70, fatG: 28 },
    [
      { name: "pasta", quantity: 12, unit: "oz" },
      { name: "marinara", quantity: 2, unit: "cup" },
      { name: "ricotta", quantity: 1, unit: "cup" },
      { name: "mozzarella", quantity: 1, unit: "cup" },
      { name: "ground beef", quantity: 0.5, unit: "lb" },
    ],
    ["Brown beef and stir into marinara.", "Toss parboiled pasta with sauce and ricotta.", "Top with mozzarella and bake until bubbling."]),
  e("dinner", "Honey Garlic Pork Chops", "American", ["fast"], 10, 20,
    { calories: 610, proteinG: 40, carbsG: 58, fatG: 20 },
    [
      { name: "pork chops", quantity: 12, unit: "oz" },
      { name: "honey", quantity: 2, unit: "tbsp" },
      { name: "garlic", quantity: 3, unit: "cloves" },
      { name: "green beans", quantity: 2, unit: "cups" },
      { name: "rice", quantity: 1, unit: "cup" },
    ],
    ["Cook rice and steam green beans.", "Sear pork chops.", "Glaze with honey and garlic; rest before serving."]),
  e("dinner", "Hearty Vegetarian Chili", "Mexican", ["budget", "vegetarian"], 15, 20,
    { calories: 420, proteinG: 18, carbsG: 74, fatG: 6 },
    [
      { name: "black beans", quantity: 1, unit: "can" },
      { name: "kidney beans", quantity: 1, unit: "can" },
      { name: "tomato", quantity: 3, unit: "whole" },
      { name: "onion", quantity: 1, unit: "whole" },
      { name: "bell pepper", quantity: 1, unit: "whole" },
      { name: "corn", quantity: 1, unit: "cup" },
    ],
    ["Sauté onion and pepper.", "Add beans, tomatoes, corn, and chili spices.", "Simmer 15 minutes and serve."]),
  e("dinner", "Coconut Chickpea Curry", "Indian", ["budget", "vegetarian", "fast"], 10, 20,
    { calories: 520, proteinG: 14, carbsG: 68, fatG: 20 },
    [
      { name: "chickpea", quantity: 1, unit: "can" },
      { name: "coconut milk", quantity: 1, unit: "can" },
      { name: "curry powder", quantity: 1, unit: "tbsp" },
      { name: "spinach", quantity: 3, unit: "cups" },
      { name: "rice", quantity: 1, unit: "cup" },
      { name: "onion", quantity: 1, unit: "whole" },
    ],
    ["Cook rice.", "Sauté onion with curry powder; add chickpeas and coconut milk.", "Simmer, wilt in spinach, and serve over rice."]),
  e("dinner", "Garlic Butter Shrimp Pasta", "Italian", ["fast", "high_protein"], 10, 15,
    { calories: 640, proteinG: 40, carbsG: 58, fatG: 24 },
    [
      { name: "shrimp", quantity: 12, unit: "oz" },
      { name: "pasta", quantity: 8, unit: "oz" },
      { name: "butter", quantity: 3, unit: "tbsp" },
      { name: "garlic", quantity: 4, unit: "cloves" },
      { name: "parsley", quantity: 0.25, unit: "cup" },
      { name: "lemon", quantity: 1, unit: "whole" },
    ],
    ["Boil pasta, reserving a little water.", "Sauté garlic in butter, add shrimp until pink.", "Toss with pasta, parsley, and lemon."]),
  e("dinner", "BBQ Chicken Thighs with Sweet Potatoes", "American", ["family", "budget"], 15, 35,
    { calories: 620, proteinG: 42, carbsG: 48, fatG: 26 },
    [
      { name: "chicken thighs", quantity: 1.5, unit: "lb" },
      { name: "bbq sauce", quantity: 4, unit: "tbsp" },
      { name: "sweet potato", quantity: 2, unit: "whole" },
      { name: "coleslaw mix", quantity: 2, unit: "cup" },
    ],
    ["Roast sweet potato wedges.", "Bake chicken thighs, basting with BBQ sauce.", "Serve with dressed slaw."]),
  e("dinner", "Herb-Crusted Cod with Roasted Vegetables", "Mediterranean", ["high_protein"], 15, 20,
    { calories: 430, proteinG: 38, carbsG: 22, fatG: 18 },
    [
      { name: "cod", quantity: 12, unit: "oz" },
      { name: "zucchini", quantity: 2, unit: "whole" },
      { name: "bell pepper", quantity: 1, unit: "whole" },
      { name: "breadcrumbs", quantity: 0.5, unit: "cup" },
      { name: "olive oil", quantity: 2, unit: "tbsp" },
    ],
    ["Roast zucchini and peppers with oil.", "Press herbed breadcrumbs onto cod.", "Bake cod until it flakes; plate with vegetables."]),
  e("dinner", "Stuffed Bell Peppers", "American", ["family"], 20, 30,
    { calories: 560, proteinG: 34, carbsG: 40, fatG: 26 },
    [
      { name: "bell pepper", quantity: 4, unit: "whole" },
      { name: "ground beef", quantity: 1, unit: "lb" },
      { name: "rice", quantity: 1, unit: "cup" },
      { name: "tomato", quantity: 2, unit: "whole" },
      { name: "mozzarella", quantity: 0.5, unit: "cup" },
    ],
    ["Brown beef and mix with cooked rice and chopped tomato.", "Stuff halved peppers.", "Top with mozzarella and bake until peppers soften."]),
  e("dinner", "Teriyaki Chicken Rice Bowls", "Asian", ["family", "fast"], 10, 20,
    { calories: 570, proteinG: 38, carbsG: 60, fatG: 16 },
    [
      { name: "chicken thighs", quantity: 12, unit: "oz" },
      { name: "teriyaki sauce", quantity: 3, unit: "tbsp" },
      { name: "rice", quantity: 1, unit: "cup" },
      { name: "broccoli", quantity: 2, unit: "cups" },
      { name: "sesame seeds", quantity: 1, unit: "tbsp" },
    ],
    ["Cook rice and steam broccoli.", "Sear chicken, then glaze with teriyaki.", "Bowl up and finish with sesame seeds."]),
  e("dinner", "Creamy Mushroom Risotto", "Italian", ["vegetarian"], 10, 35,
    { calories: 520, proteinG: 14, carbsG: 70, fatG: 18 },
    [
      { name: "arborio rice", quantity: 1, unit: "cup" },
      { name: "mushroom", quantity: 3, unit: "cup" },
      { name: "parmesan", quantity: 0.5, unit: "cup" },
      { name: "broth", quantity: 4, unit: "cup" },
      { name: "onion", quantity: 1, unit: "whole" },
      { name: "butter", quantity: 2, unit: "tbsp" },
    ],
    ["Sauté onion and mushrooms in butter.", "Add rice, then ladle in warm broth gradually, stirring.", "Finish with parmesan when the rice is creamy."]),
];
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter @weektable/ai test`
Expected: PASS (all meal-bank integrity tests).

- [ ] **Step 5: Export, build, commit** — add to `packages/ai/src/index.ts`:

```ts
export * from "./meal-bank.js";
```

```powershell
pnpm --filter @weektable/ai build
git add packages/ai/src/meal-bank.ts packages/ai/src/meal-bank.test.ts packages/ai/src/index.ts
git commit -m "feat(ai): 32-meal demo bank with cuisine and goal tags"
```

---

### Task 4: Seeded persona-aware generation + bank-based variations (rewrite `demo-plan.ts`)

**Files:**
- Rewrite: `packages/ai/src/demo-plan.ts`
- Test: `packages/ai/src/demo-plan.test.ts` (new)

**Interfaces:**
- Consumes: `MEAL_BANK`, `MealBankEntry` (Task 3); `mulberry32`, `hashString`, `estimateIngredientCents` (Task 2); `mealContainsAllergen` from `./allergen-filter.js`.
- Produces (Tasks 5–7 rely on these exact signatures):
  - `buildDemoWeeklyPlan(preferences?: Partial<OnboardingPayload>, seed?: number): WeeklyMealPlan`
  - `interface VariationOptions { currentMeal?: PlannedMeal; excludeTitles?: string[]; allergies?: string[]; dislikedIngredients?: string[]; seed?: number; householdSize?: number }`
  - `buildDemoMealVariation(currentMealTitle: string, variation: "cheaper" | "faster" | "higher_protein" | "swap", opts?: VariationOptions): PlannedMeal`
  - `mealTotalCents(meal: Pick<PlannedMeal, "ingredients">): number`

- [ ] **Step 1: Write the failing tests** — `packages/ai/src/demo-plan.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import type { OnboardingPayload } from "@weektable/shared";
import {
  buildDemoWeeklyPlan,
  buildDemoMealVariation,
  mealTotalCents,
} from "./demo-plan.js";
import { MEAL_BANK } from "./meal-bank.js";

const prefs = (over: Partial<OnboardingPayload> = {}): Partial<OnboardingPayload> => ({
  displayName: "Alex",
  householdSize: 2,
  allergies: [],
  dislikedIngredients: [],
  cuisines: ["Italian", "Mexican"],
  spiceLevel: 2,
  cookingStyle: "Simple weeknight",
  budgetCentsWeek: 12000,
  maxCookMinutes: 60,
  goals: ["time"],
  location: "Phoenix, AZ",
  ...over,
});

const allMeals = (plan: ReturnType<typeof buildDemoWeeklyPlan>) =>
  plan.days.flatMap((d) => d.meals);
const titlesOf = (plan: ReturnType<typeof buildDemoWeeklyPlan>, type: string) =>
  plan.days.map((d) => d.meals.find((m) => m.mealType === type)!.title);

describe("buildDemoWeeklyPlan", () => {
  it("★ never includes allergens or dislikes across many seeds", () => {
    const p = prefs({ allergies: ["peanut", "shrimp"], dislikedIngredients: ["mushroom"] });
    for (let seed = 1; seed <= 25; seed++) {
      for (const meal of allMeals(buildDemoWeeklyPlan(p, seed))) {
        const hay = [meal.title, ...meal.ingredients.map((i) => i.name)]
          .join(" ")
          .toLowerCase();
        expect(hay).not.toContain("peanut");
        expect(hay).not.toContain("shrimp");
        expect(hay).not.toContain("mushroom");
      }
    }
  });

  it("is deterministic for the same seed and varied across seeds", () => {
    const a = buildDemoWeeklyPlan(prefs(), 42);
    const b = buildDemoWeeklyPlan(prefs(), 42);
    expect(a).toEqual(b);
    const dinnerSets = new Set(
      [1, 2, 3, 4, 5].map((s) =>
        JSON.stringify(titlesOf(buildDemoWeeklyPlan(prefs(), s), "dinner")),
      ),
    );
    expect(dinnerSets.size).toBeGreaterThanOrEqual(2);
  });

  it("follows the week patterns: 3 breakfasts, 4 lunches, 7 distinct dinners", () => {
    const plan = buildDemoWeeklyPlan(prefs(), 7);
    expect(plan.days).toHaveLength(7);
    const b = titlesOf(plan, "breakfast");
    expect(b[0]).toBe(b[1]);
    expect(b[2]).toBe(b[3]);
    expect(b[4]).toBe(b[5]);
    expect(b[6]).toBe(b[0]);
    expect(new Set(b).size).toBe(3);
    const l = titlesOf(plan, "lunch");
    expect(l[0]).toBe(l[1]);
    expect(l[2]).toBe(l[3]);
    expect(l[4]).toBe(l[5]);
    expect(new Set(l).size).toBe(4);
    const d = titlesOf(plan, "dinner");
    expect(new Set(d).size).toBe(7);
  });

  it("respects maxCookMinutes when the pool allows", () => {
    const plan = buildDemoWeeklyPlan(prefs({ maxCookMinutes: 30 }), 3);
    for (const meal of allMeals(plan)) {
      expect(meal.prepMin + meal.cookMin).toBeLessThanOrEqual(30);
    }
  });

  it("relaxes time (never allergens) when the pool is too small", () => {
    const p = prefs({ maxCookMinutes: 5, allergies: ["shrimp"] });
    const plan = buildDemoWeeklyPlan(p, 9);
    expect(allMeals(plan)).toHaveLength(21);
    for (const meal of allMeals(plan)) {
      const hay = [meal.title, ...meal.ingredients.map((i) => i.name)]
        .join(" ")
        .toLowerCase();
      expect(hay).not.toContain("shrimp");
    }
  });

  it("scales servings and quantities to household size", () => {
    const two = buildDemoWeeklyPlan(prefs({ householdSize: 2 }), 11);
    const four = buildDemoWeeklyPlan(prefs({ householdSize: 4 }), 11);
    for (let d = 0; d < 7; d++) {
      for (let m = 0; m < 3; m++) {
        const m2 = two.days[d].meals[m];
        const m4 = four.days[d].meals[m];
        expect(m4.title).toBe(m2.title);
        expect(m4.servings).toBe(4);
        expect(m4.ingredients[0].quantity).toBeCloseTo(
          m2.ingredients[0].quantity * 2,
          1,
        );
      }
    }
  });

  it("writes the summary from the actual selection", () => {
    const plan = buildDemoWeeklyPlan(prefs(), 13);
    expect(plan.weekSummary.length).toBeGreaterThan(20);
    expect(plan.weekSummary).toContain("·");
  });
});

describe("buildDemoMealVariation", () => {
  const alfredo = MEAL_BANK.find((m) => m.title === "One-Pot Chicken Alfredo")!;
  const ziti = MEAL_BANK.find((m) => m.title === "Baked Ziti")!;
  const risotto = MEAL_BANK.find((m) => m.title === "Creamy Mushroom Risotto")!;

  it("matches the current meal's type and avoids plan titles", () => {
    const plan = buildDemoWeeklyPlan(prefs(), 7);
    const planTitles = allMeals(plan).map((m) => m.title);
    const current = plan.days[0].meals.find((m) => m.mealType === "breakfast")!;
    const result = buildDemoMealVariation(current.title, "swap", {
      currentMeal: current,
      excludeTitles: planTitles,
      seed: 1,
    });
    expect(result.mealType).toBe("breakfast");
    expect(result.title).not.toBe(current.title);
    expect(planTitles).not.toContain(result.title);
  });

  it("cheaper actually costs less", () => {
    const result = buildDemoMealVariation(alfredo.title, "cheaper", {
      currentMeal: alfredo,
      seed: 2,
    });
    expect(mealTotalCents(result)).toBeLessThan(mealTotalCents(alfredo));
  });

  it("faster actually takes less time", () => {
    const result = buildDemoMealVariation(ziti.title, "faster", {
      currentMeal: ziti,
      seed: 3,
    });
    expect(result.prepMin + result.cookMin).toBeLessThan(
      ziti.prepMin + ziti.cookMin,
    );
  });

  it("higher_protein actually has more protein", () => {
    const result = buildDemoMealVariation(risotto.title, "higher_protein", {
      currentMeal: risotto,
      seed: 4,
    });
    expect(result.nutrition.proteinG).toBeGreaterThan(
      risotto.nutrition.proteinG,
    );
  });

  it("★ respects allergies and is seed-deterministic", () => {
    const a = buildDemoMealVariation(alfredo.title, "swap", {
      currentMeal: alfredo,
      allergies: ["chicken", "shrimp"],
      seed: 5,
    });
    const b = buildDemoMealVariation(alfredo.title, "swap", {
      currentMeal: alfredo,
      allergies: ["chicken", "shrimp"],
      seed: 5,
    });
    expect(a).toEqual(b);
    const hay = [a.title, ...a.ingredients.map((i) => i.name)]
      .join(" ")
      .toLowerCase();
    expect(hay).not.toContain("chicken");
    expect(hay).not.toContain("shrimp");
  });

  it("keeps working with the legacy 2-arg call", () => {
    const result = buildDemoMealVariation("Some Old Meal", "swap");
    expect(result.title.length).toBeGreaterThan(3);
    expect(result.ingredients.length).toBeGreaterThanOrEqual(1);
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `pnpm --filter @weektable/ai test`
Expected: FAIL — `mealTotalCents` not exported / new signatures missing.

- [ ] **Step 3: Rewrite** — replace the entire contents of `packages/ai/src/demo-plan.ts` with:

```ts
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
const SAFE_FALLBACKS: Record<BankMealType, MealBankEntry> = {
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
};

function sanitizedFallback(type: BankMealType, banned: string[]): MealBankEntry {
  const base = SAFE_FALLBACKS[type];
  const kept = base.ingredients.filter(
    (i) => !banned.some((b) => i.name.toLowerCase().includes(b.trim().toLowerCase())),
  );
  return { ...base, ingredients: kept.length > 0 ? kept : [base.ingredients[0]] };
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
  const type = (opts.currentMeal?.mealType ?? "dinner") as BankMealType;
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter @weektable/ai test`
Expected: PASS — all demo-plan tests including both ★ safety tests.

- [ ] **Step 5: Build and commit**

```powershell
pnpm --filter @weektable/ai build
git add packages/ai/src/demo-plan.ts packages/ai/src/demo-plan.test.ts
git commit -m "feat(ai): seeded persona-aware demo weeks + honest bank-based variations"
```

---

### Task 5: Provider plumbing for seeds and variation context

**Files:**
- Modify: `packages/ai/src/provider.ts`
- Modify: `packages/ai/src/providers/demo.ts`
- Test: `packages/ai/src/providers/demo.test.ts` (new)

**Interfaces:**
- Consumes: Task 4's `buildDemoWeeklyPlan(preferences, seed)` and `buildDemoMealVariation(title, variation, opts)`.
- Produces (Tasks 6–7 call these through `getAIProvider()`):
  - `MealPlanGenerationInput` gains `seed?: number`.
  - `interface MealVariationInput { currentMealTitle: string; preferences: OnboardingPayload; variation: "cheaper" | "faster" | "higher_protein" | "swap"; currentMeal?: PlannedMeal; excludeTitles?: string[]; seed?: number }`
  - `AIProvider.generateMealVariation(input: MealVariationInput): Promise<PlannedMeal>`
  - The Gemini provider keeps ignoring the new optional fields — no changes to `gemini.ts`.

- [ ] **Step 1: Write the failing test** — `packages/ai/src/providers/demo.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import type { OnboardingPayload } from "@weektable/shared";
import { createDemoProvider } from "./demo.js";

const preferences: OnboardingPayload = {
  displayName: "Alex",
  householdSize: 2,
  allergies: ["shrimp"],
  dislikedIngredients: [],
  cuisines: ["Italian"],
  spiceLevel: 2,
  cookingStyle: "Simple weeknight",
  budgetCentsWeek: 12000,
  maxCookMinutes: 60,
  goals: ["time"],
  location: "Phoenix, AZ",
};

describe("demo provider", () => {
  it("passes seed through (same seed → same plan, no allergens)", async () => {
    const p = createDemoProvider();
    const base = { preferences, pantryNames: [], weekStartIso: "2026-07-06" };
    const a = await p.generateWeeklyPlan({ ...base, seed: 5 });
    const b = await p.generateWeeklyPlan({ ...base, seed: 5 });
    expect(a).toEqual(b);
    for (const day of a.days) {
      for (const meal of day.meals) {
        const hay = [meal.title, ...meal.ingredients.map((i) => i.name)]
          .join(" ")
          .toLowerCase();
        expect(hay).not.toContain("shrimp");
      }
    }
  });

  it("passes variation context through", async () => {
    const p = createDemoProvider();
    const result = await p.generateMealVariation({
      currentMealTitle: "Sheet Pan Salmon & Broccoli",
      preferences,
      variation: "swap",
      currentMeal: {
        mealType: "breakfast",
        title: "Sheet Pan Salmon & Broccoli",
        prepMin: 10,
        cookMin: 20,
        servings: 2,
        instructions: ["x", "y", "z"],
        nutrition: { calories: 500, proteinG: 30, carbsG: 40, fatG: 20 },
        ingredients: [{ name: "salmon", quantity: 12, unit: "oz" }],
      },
      excludeTitles: ["Greek Yogurt Berry Parfaits"],
      seed: 9,
    });
    expect(result.mealType).toBe("breakfast");
    expect(result.title).not.toBe("Greek Yogurt Berry Parfaits");
    expect(result.title).not.toBe("Sheet Pan Salmon & Broccoli");
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `pnpm --filter @weektable/ai test`
Expected: FAIL — type errors: `seed`/`currentMeal`/`excludeTitles` not on the input types.

- [ ] **Step 3: Implement** — in `packages/ai/src/provider.ts`, replace the two interfaces at the top with:

```ts
export interface MealPlanGenerationInput {
  preferences: OnboardingPayload;
  pantryNames: string[];
  weekStartIso: string;
  variationHint?: string;
  /** Optional PRNG seed for deterministic demo generation. */
  seed?: number;
}

export interface MealVariationInput {
  currentMealTitle: string;
  preferences: OnboardingPayload;
  variation: "cheaper" | "faster" | "higher_protein" | "swap";
  /** The meal being replaced (type, times, nutrition, ingredients). */
  currentMeal?: PlannedMeal;
  /** Titles already in the plan — variations must avoid these. */
  excludeTitles?: string[];
  seed?: number;
}

export interface AIProvider {
  generateWeeklyPlan(input: MealPlanGenerationInput): Promise<WeeklyMealPlan>;
  generateMealVariation(input: MealVariationInput): Promise<PlannedMeal>;
}
```

(`getAIProvider` below the interfaces is unchanged. `gemini.ts` compiles as-is because its destructuring only touches the original fields.)

Replace `packages/ai/src/providers/demo.ts` with:

```ts
import type { AIProvider } from "../provider.js";
import { buildDemoMealVariation, buildDemoWeeklyPlan } from "../demo-plan.js";

export function createDemoProvider(): AIProvider {
  return {
    async generateWeeklyPlan(input) {
      return buildDemoWeeklyPlan(input.preferences, input.seed);
    },
    async generateMealVariation(input) {
      return buildDemoMealVariation(input.currentMealTitle, input.variation, {
        currentMeal: input.currentMeal,
        excludeTitles: input.excludeTitles,
        allergies: input.preferences.allergies,
        dislikedIngredients: input.preferences.dislikedIngredients,
        seed: input.seed,
        householdSize: input.preferences.householdSize,
      });
    },
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter @weektable/ai test`
Expected: PASS.

- [ ] **Step 5: Build and commit**

```powershell
pnpm --filter @weektable/ai build
git add packages/ai/src/provider.ts packages/ai/src/providers/demo.ts packages/ai/src/providers/demo.test.ts
git commit -m "feat(ai): thread seed and variation context through provider interface"
```

---

### Task 6: Weekly quota reset in the web demo store

**Files:**
- Modify: `apps/web/lib/demo-store.ts`
- Modify: `apps/web/app/api/me/route.ts`, `apps/web/app/api/jobs/weekly-plan/route.ts`, `apps/web/app/api/jobs/meal-swap/route.ts`
- Test: `apps/web/tests/unit/demo-store.test.ts` (new)

**Interfaces:**
- Consumes: `startOfUtcWeek(d: Date): Date` from `apps/web/lib/quotas.ts` (already exists).
- Produces: `DemoState.quotaWeekKey: string` (format `YYYY-MM-DD`, Monday UTC) and `normalizeQuotaWeek(user: DemoState, now?: Date): DemoState`. Every quota-touching route calls it right after `getOrCreateDemoUser`.

**Precondition:** Tasks 2–5 built `@weektable/ai` (`pnpm --filter @weektable/ai build`) — web tests import its `dist/`.

- [ ] **Step 1: Write the failing test** — `apps/web/tests/unit/demo-store.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import {
  getOrCreateDemoUser,
  normalizeQuotaWeek,
} from "../../lib/demo-store";

describe("normalizeQuotaWeek", () => {
  it("initializes new users with the current week key", () => {
    const user = getOrCreateDemoUser("quota-fresh");
    normalizeQuotaWeek(user, new Date("2026-07-10T12:00:00Z"));
    expect(user.quotaWeekKey).toBe("2026-07-06"); // Monday of that week
  });

  it("resets counters when the week rolls over", () => {
    const user = getOrCreateDemoUser("quota-rollover");
    user.quotaWeekKey = "2026-06-29";
    user.weeklyPlansUsed = 1;
    user.swapsUsed = 3;
    normalizeQuotaWeek(user, new Date("2026-07-10T12:00:00Z"));
    expect(user.quotaWeekKey).toBe("2026-07-06");
    expect(user.weeklyPlansUsed).toBe(0);
    expect(user.swapsUsed).toBe(0);
  });

  it("does not reset within the same week", () => {
    const user = getOrCreateDemoUser("quota-same-week");
    normalizeQuotaWeek(user, new Date("2026-07-06T00:30:00Z"));
    user.weeklyPlansUsed = 1;
    user.swapsUsed = 2;
    normalizeQuotaWeek(user, new Date("2026-07-12T23:00:00Z")); // Sunday, same week
    expect(user.weeklyPlansUsed).toBe(1);
    expect(user.swapsUsed).toBe(2);
  });

  it("treats a missing key as a different week", () => {
    const user = getOrCreateDemoUser("quota-missing");
    // simulate a pre-upgrade in-memory session
    (user as { quotaWeekKey?: string }).quotaWeekKey = undefined;
    user.swapsUsed = 2;
    normalizeQuotaWeek(user, new Date("2026-07-10T12:00:00Z"));
    expect(user.quotaWeekKey).toBe("2026-07-06");
    expect(user.swapsUsed).toBe(0);
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `pnpm --filter @weektable/web test`
Expected: FAIL — `normalizeQuotaWeek` is not exported.

- [ ] **Step 3: Implement in `apps/web/lib/demo-store.ts`**

Add to the imports at the top:

```ts
import { startOfUtcWeek } from "./quotas";
```

Add `quotaWeekKey: string;` to the `DemoState` interface (after `tier`).

In `getOrCreateDemoUser`, add `quotaWeekKey: currentWeekKey(),` to the freshly created user object (next to `tier: "free"`).

Add below `saveDemoUser`:

```ts
function currentWeekKey(now = new Date()): string {
  return startOfUtcWeek(now).toISOString().slice(0, 10);
}

/**
 * Weekly quota rollover: on a new UTC week (Monday start), zero the
 * counters. Missing key (older in-process sessions) counts as a new week.
 */
export function normalizeQuotaWeek(user: DemoState, now = new Date()): DemoState {
  const key = currentWeekKey(now);
  if (user.quotaWeekKey !== key) {
    user.quotaWeekKey = key;
    user.weeklyPlansUsed = 0;
    user.swapsUsed = 0;
    saveDemoUser(user);
  }
  return user;
}
```

- [ ] **Step 4: Wire the three routes**

In `apps/web/app/api/me/route.ts`, `apps/web/app/api/jobs/weekly-plan/route.ts`, and `apps/web/app/api/jobs/meal-swap/route.ts`: add `normalizeQuotaWeek` to the existing `@/lib/demo-store` import list, and insert this line directly after `const user = getOrCreateDemoUser(sessionId);`:

```ts
normalizeQuotaWeek(user);
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm --filter @weektable/web test`
Expected: PASS (new demo-store tests + existing quotas/deep-links tests).

- [ ] **Step 6: Commit**

```powershell
git add apps/web/lib/demo-store.ts apps/web/tests/unit/demo-store.test.ts apps/web/app/api/me/route.ts apps/web/app/api/jobs/weekly-plan/route.ts apps/web/app/api/jobs/meal-swap/route.ts
git commit -m "fix(web): weekly quota counters reset on UTC week rollover"
```

---

### Task 7: Deterministic prices + checkoff-preserving rebuilds + route context

**Files:**
- Modify: `apps/web/lib/demo-store.ts` (shared `buildShoppingItems`, rewrite `persistWeeklyPlan` + `replaceMealRecipe` internals)
- Modify: `apps/web/app/api/jobs/weekly-plan/route.ts` (seed)
- Modify: `apps/web/app/api/jobs/meal-swap/route.ts` (variation context + seed)
- Test: append to `apps/web/tests/unit/demo-store.test.ts`

**Interfaces:**
- Consumes: `estimateIngredientCents`, `hashString` from `@weektable/ai` (Task 2); `MealVariationInput` shape (Task 5).
- Produces: `persistWeeklyPlan` / `replaceMealRecipe` keep their existing exported signatures; rebuilds now preserve `id`/`checked`/`haveAtHome` for surviving ingredient names. `estCents` is always recomputed deterministically — for unchanged quantities this equals the previous value, which is the stability the spec's A3 "keep estCents" is after (recomputing also keeps price honest when the quantity changed).

- [ ] **Step 1: Write the failing tests** — append to `apps/web/tests/unit/demo-store.test.ts`:

```ts
import type { PlannedMeal, WeeklyMealPlan } from "@weektable/ai";
import { estimateIngredientCents } from "@weektable/ai";
import { persistWeeklyPlan, replaceMealRecipe } from "../../lib/demo-store";

const pm = (
  title: string,
  ingredients: { name: string; quantity: number; unit: string }[],
): PlannedMeal => ({
  mealType: "dinner",
  title,
  prepMin: 10,
  cookMin: 20,
  servings: 2,
  instructions: ["Prep.", "Cook.", "Serve."],
  nutrition: { calories: 500, proteinG: 30, carbsG: 40, fatG: 20 },
  ingredients,
});

describe("shopping list build + rebuild", () => {
  const miniPlan: WeeklyMealPlan = {
    weekSummary: "test week",
    days: [
      {
        dayOfWeek: 0,
        meals: [
          pm("Chicken Rice", [
            { name: "rice", quantity: 1, unit: "cup" },
            { name: "chicken breast", quantity: 8, unit: "oz" },
          ]),
        ],
      },
      {
        dayOfWeek: 1,
        meals: [
          pm("Veg Rice", [
            { name: "rice", quantity: 1, unit: "cup" },
            { name: "broccoli", quantity: 2, unit: "cups" },
          ]),
        ],
      },
    ],
  };

  it("aggregates quantities and prices deterministically", () => {
    const user = getOrCreateDemoUser("list-build");
    persistWeeklyPlan(user, miniPlan, "2026-07-06");
    const plan = user.plans[0];
    const items = user.shoppingLists[plan.shoppingListId];
    const rice = items.find((i) => i.name === "rice")!;
    expect(rice.quantity).toBe(2);
    expect(rice.estCents).toBe(estimateIngredientCents("rice", 2, "cup"));
    const chicken = items.find((i) => i.name === "chicken breast")!;
    expect(chicken.estCents).toBe(
      estimateIngredientCents("chicken breast", 8, "oz"),
    );
  });

  it("preserves checked/haveAtHome/id for surviving items across a swap", () => {
    const user = getOrCreateDemoUser("list-merge");
    persistWeeklyPlan(user, miniPlan, "2026-07-06");
    const plan = user.plans[0];
    const before = user.shoppingLists[plan.shoppingListId];
    const riceBefore = before.find((i) => i.name === "rice")!;
    const chickenBefore = before.find((i) => i.name === "chicken breast")!;
    riceBefore.checked = true;
    chickenBefore.haveAtHome = true;

    replaceMealRecipe(
      user,
      plan.id,
      plan.meals[1].id, // swap "Veg Rice"
      pm("Tofu Rice", [
        { name: "rice", quantity: 1, unit: "cup" },
        { name: "tofu", quantity: 8, unit: "oz" },
      ]),
    );

    const after = user.shoppingLists[plan.shoppingListId];
    const rice = after.find((i) => i.name === "rice")!;
    expect(rice.checked).toBe(true);
    expect(rice.id).toBe(riceBefore.id);
    expect(rice.quantity).toBe(2);
    expect(rice.estCents).toBe(riceBefore.estCents); // same qty → same price
    expect(after.find((i) => i.name === "chicken breast")!.haveAtHome).toBe(true);
    expect(after.find((i) => i.name === "broccoli")).toBeUndefined();
    const tofu = after.find((i) => i.name === "tofu")!;
    expect(tofu.checked).toBe(false);
    expect(tofu.haveAtHome).toBe(false);
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `pnpm --filter @weektable/web test`
Expected: FAIL — `rice.estCents` is random today, and `checked` is wiped on rebuild.

- [ ] **Step 3: Implement in `apps/web/lib/demo-store.ts`**

Change the `@weektable/ai` import line to:

```ts
import { estimateIngredientCents, guessStoreSection } from "@weektable/ai";
```

Add this helper below `function id(...)`:

```ts
/**
 * Aggregate a plan's meals into shopping items. When `previous` is given
 * (rebuild after a swap), surviving ingredient names keep their id,
 * checked, and haveAtHome flags; prices recompute deterministically.
 */
function buildShoppingItems(
  user: DemoState,
  meals: DemoMeal[],
  previous?: DemoShoppingItem[],
): DemoShoppingItem[] {
  const prevByKey = new Map<string, DemoShoppingItem>();
  for (const p of previous ?? []) prevByKey.set(p.name.toLowerCase(), p);

  const agg = new Map<string, DemoShoppingItem>();
  for (const m of meals) {
    const r = user.recipes[m.recipeId];
    if (!r) continue;
    for (const ing of r.ingredients) {
      const key = ing.name.toLowerCase();
      const existing = agg.get(key);
      if (existing) {
        existing.quantity += ing.quantity;
        continue;
      }
      const prev = prevByKey.get(key);
      agg.set(key, {
        id: prev?.id ?? id("item"),
        name: ing.name,
        quantity: ing.quantity,
        unit: ing.unit,
        section: guessStoreSection(ing.name),
        estCents: 0, // finalized below once quantities are summed
        checked: prev?.checked ?? false,
        haveAtHome:
          prev?.haveAtHome ??
          user.pantry.some(
            (p) =>
              p.toLowerCase().includes(key) || key.includes(p.toLowerCase()),
          ),
      });
    }
  }

  const items = Array.from(agg.values());
  for (const item of items) {
    item.quantity = Math.round(item.quantity * 10) / 10;
    item.estCents = estimateIngredientCents(
      item.name,
      item.quantity,
      item.unit,
    );
  }
  return items;
}
```

Rewrite `persistWeeklyPlan` (drop the inline `agg` logic):

```ts
export function persistWeeklyPlan(
  user: DemoState,
  plan: WeeklyMealPlan,
  weekStart: string,
): { planId: string; jobId: string } {
  const planId = id("plan");
  const listId = id("list");
  const meals: DemoMeal[] = [];

  for (const day of plan.days) {
    for (const m of day.meals) {
      const recipeId = id("recipe");
      user.recipes[recipeId] = {
        id: recipeId,
        title: m.title,
        instructions: m.instructions,
        prepMin: m.prepMin,
        cookMin: m.cookMin,
        servings: m.servings,
        nutrition: m.nutrition,
        ingredients: m.ingredients,
      };
      meals.push({
        id: id("meal"),
        dayOfWeek: day.dayOfWeek,
        mealType: m.mealType,
        recipeId,
        servings: m.servings,
      });
    }
  }

  user.shoppingLists[listId] = buildShoppingItems(user, meals);
  user.plans.unshift({
    id: planId,
    weekStart,
    status: "ready",
    weekSummary: plan.weekSummary,
    meals,
    shoppingListId: listId,
  });
  user.weeklyPlansUsed += 1;

  const jobId = id("job");
  user.jobs[jobId] = {
    id: jobId,
    type: "weekly_plan",
    status: "completed",
    progress: 100,
    mealPlanId: planId,
  };
  saveDemoUser(user);
  return { planId, jobId };
}
```

In `replaceMealRecipe`, replace everything from the `// rebuild shopping list` comment through the `user.shoppingLists[plan.shoppingListId] = ...` line with:

```ts
  user.shoppingLists[plan.shoppingListId] = buildShoppingItems(
    user,
    plan.meals,
    user.shoppingLists[plan.shoppingListId],
  );
```

- [ ] **Step 4: Thread seeds/context through the job routes**

`apps/web/app/api/jobs/weekly-plan/route.ts` — add `seed` to both `generateWeeklyPlan` calls:

```ts
    let plan = await provider.generateWeeklyPlan({
      preferences: user.onboarding,
      pantryNames: user.pantry,
      weekStartIso: mondayIso(),
      seed: Date.now() + user.weeklyPlansUsed,
    });
```

and in the allergen-retry call add `seed: Date.now() + user.weeklyPlansUsed + 1,` alongside the existing `variationHint`.

`apps/web/app/api/jobs/meal-swap/route.ts` — add `hashString` to the `@weektable/ai` import, then replace the two `generateMealVariation` calls. Insert before the `try`-block's first call:

```ts
    const excludeTitles = plan.meals
      .map((m) => user.recipes[m.recipeId]?.title)
      .filter((t): t is string => Boolean(t));
    const currentMeal = {
      mealType: meal.mealType as "breakfast" | "lunch" | "dinner" | "snack",
      title: current.title,
      prepMin: current.prepMin,
      cookMin: current.cookMin,
      servings: current.servings,
      instructions: current.instructions,
      nutrition: current.nutrition,
      ingredients: current.ingredients,
    };
    const seed = hashString(`${planId}:${mealId}:${mode}:${user.swapsUsed}`);
```

First call becomes:

```ts
    let variation = await provider.generateMealVariation({
      currentMealTitle: current.title,
      preferences: user.onboarding,
      variation: mode,
      currentMeal,
      excludeTitles,
      seed,
    });
```

Retry call is identical except `seed: seed + 1`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm --filter @weektable/web test`
Expected: PASS.

- [ ] **Step 6: Manual smoke + commit**

Run: `pnpm dev` → generate a week, check two list items, swap a meal, confirm the two checkmarks survive and prices didn't re-roll. Then:

```powershell
git add apps/web/lib/demo-store.ts apps/web/tests/unit/demo-store.test.ts apps/web/app/api/jobs/weekly-plan/route.ts apps/web/app/api/jobs/meal-swap/route.ts
git commit -m "fix(web): deterministic list prices + checkoff-preserving swap rebuilds"
```

---

### Task 8: Pantry API + Pantry page

**Files:**
- Create: `apps/web/app/api/pantry/route.ts`
- Create: `apps/web/app/pantry/page.tsx`
- Modify: `apps/web/app/api/onboarding/route.ts` (normalize pantry seeding)

**Interfaces:**
- Consumes: `canAddPantryItem`, `FREE_LIMITS` from `@weektable/shared` (Task 1); `DemoState.pantry: string[]` (existing).
- Produces: `GET /api/pantry → { items: string[]; cap: number | null; tier }`, `POST { name } → { items } | 403 { error, code: "PANTRY_CAP" }`, `DELETE { name } → { items }`. Pantry items are stored trimmed + lowercased, deduped, ≤40 chars.

- [ ] **Step 1: Implement the API** — `apps/web/app/api/pantry/route.ts`:

```ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { canAddPantryItem, FREE_LIMITS } from "@weektable/shared";
import { getSessionId } from "@/lib/session";
import { getOrCreateDemoUser, saveDemoUser } from "@/lib/demo-store";

export async function GET() {
  const user = getOrCreateDemoUser(await getSessionId());
  return NextResponse.json({
    items: user.pantry,
    cap: user.tier === "free" ? FREE_LIMITS.pantryItems : null,
    tier: user.tier,
  });
}

const ItemSchema = z.object({ name: z.string().min(1).max(40) });

export async function POST(req: Request) {
  const parsed = ItemSchema.safeParse(await req.json());
  const name = parsed.success ? parsed.data.name.trim().toLowerCase() : "";
  if (!name) {
    return NextResponse.json({ error: "Invalid item name" }, { status: 400 });
  }
  const user = getOrCreateDemoUser(await getSessionId());
  if (user.pantry.includes(name)) {
    return NextResponse.json({ items: user.pantry });
  }
  if (!canAddPantryItem(user.pantry.length, user.tier)) {
    return NextResponse.json(
      {
        error: `Free pantry holds ${FREE_LIMITS.pantryItems} items. Upgrade to Pro for an unlimited pantry.`,
        code: "PANTRY_CAP",
      },
      { status: 403 },
    );
  }
  user.pantry.push(name);
  saveDemoUser(user);
  return NextResponse.json({ items: user.pantry });
}

export async function DELETE(req: Request) {
  const parsed = ItemSchema.safeParse(await req.json());
  const name = parsed.success ? parsed.data.name.trim().toLowerCase() : "";
  if (!name) {
    return NextResponse.json({ error: "Invalid item name" }, { status: 400 });
  }
  const user = getOrCreateDemoUser(await getSessionId());
  user.pantry = user.pantry.filter((p) => p !== name);
  saveDemoUser(user);
  return NextResponse.json({ items: user.pantry });
}
```

- [ ] **Step 2: Normalize onboarding pantry seeding** — in `apps/web/app/api/onboarding/route.ts`, replace `user.pantry = parsed.data.pantry ?? [];` with:

```ts
  user.pantry = Array.from(
    new Set(
      (parsed.data.pantry ?? [])
        .map((p) => p.trim().toLowerCase().slice(0, 40))
        .filter(Boolean),
    ),
  );
```

- [ ] **Step 3: Build the page** — `apps/web/app/pantry/page.tsx`:

```tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppNav } from "@/components/app-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface PantryData {
  items: string[];
  cap: number | null;
  tier: string;
}

export default function PantryPage() {
  const [data, setData] = useState<PantryData | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/pantry");
    if (res.ok) setData(await res.json());
  }

  useEffect(() => {
    load();
  }, []);

  async function add() {
    const name = draft.trim();
    if (!name) return;
    setError(null);
    const res = await fetch("/api/pantry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? "Could not add item");
      return;
    }
    setDraft("");
    setData((prev) => (prev ? { ...prev, items: json.items } : prev));
  }

  async function remove(name: string) {
    const res = await fetch("/api/pantry", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const json = await res.json();
    if (res.ok) {
      setData((prev) => (prev ? { ...prev, items: json.items } : prev));
    }
  }

  const atCap =
    data?.cap != null && data.items.length >= data.cap ? true : false;

  return (
    <div className="min-h-screen bg-stone-50 pb-24 md:pb-8">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <span className="text-xs font-semibold tracking-[0.2em] text-emerald-900">
            WEEKTABLE
          </span>
          <AppNav />
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <div>
          <h1 className="weektable-display text-3xl font-semibold">Pantry</h1>
          <p className="mt-2 text-stone-600">
            Items you have are marked &ldquo;have at home&rdquo; on shopping
            lists and inform your next plan.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              What&apos;s in your kitchen
              {data?.cap != null && (
                <span className="text-xs font-normal text-stone-500">
                  {data.items.length} / {data.cap}
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                add();
              }}
            >
              <Input
                placeholder="e.g. olive oil"
                value={draft}
                maxLength={40}
                onChange={(e) => setDraft(e.target.value)}
              />
              <Button type="submit" disabled={!draft.trim() || atCap}>
                Add
              </Button>
            </form>

            {error && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                {error}{" "}
                <Link href="/pricing" className="font-medium underline">
                  See Pro
                </Link>
              </div>
            )}
            {atCap && !error && (
              <p className="text-sm text-amber-800">
                Pantry is full on Free.{" "}
                <Link href="/pricing" className="font-medium underline">
                  Upgrade to Pro
                </Link>{" "}
                for unlimited items.
              </p>
            )}

            {!data ? (
              <p className="text-sm text-stone-400">Loading pantry…</p>
            ) : data.items.length === 0 ? (
              <p className="text-sm text-stone-500">
                Nothing here yet. Add staples like rice, olive oil, or eggs —
                they&apos;ll be subtracted from your shopping lists.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {data.items.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-3 py-1 text-sm text-stone-800"
                  >
                    {item}
                    <button
                      type="button"
                      aria-label={`Remove ${item}`}
                      className="ml-1 text-stone-400 hover:text-stone-700"
                      onClick={() => remove(item)}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
```

- [ ] **Step 4: Verify manually**

Run: `pnpm dev` → `/pantry`: add items (dedup works, lowercased), remove, and as Free add until 30 to see the cap message. Confirm a pantry item shows "have at home" on the next generated plan's list.

- [ ] **Step 5: Run tests + commit**

Run: `pnpm --filter @weektable/web test` — Expected: PASS (no regressions).

```powershell
git add apps/web/app/api/pantry/route.ts apps/web/app/pantry/page.tsx apps/web/app/api/onboarding/route.ts
git commit -m "feat(web): pantry page + capped pantry API"
```

---

### Task 9: History helper, `/plans/latest` redirects, Account page, five-tab nav

**Files:**
- Create: `apps/web/lib/history.ts`
- Test: `apps/web/tests/unit/history.test.ts`
- Create: `apps/web/app/plans/latest/route.ts`, `apps/web/app/plans/latest/list/route.ts`
- Create: `apps/web/app/account/page.tsx`
- Rewrite: `apps/web/components/app-nav.tsx`

**Interfaces:**
- Consumes: `FREE_LIMITS.planHistory` (= 2) from `@weektable/shared`.
- Produces: `splitPlansForTier<T>(plans: T[], tier: SubscriptionTier): { visible: T[]; lockedCount: number }` — Task 10's `/api/me` and plan routes reuse it. Nav tabs: Home `/dashboard`, Plan `/plans/latest`, List `/plans/latest/list`, Pantry `/pantry`, Account `/account`. (Next.js prefers the static `latest` segment over `[id]`, so the redirects coexist with the dynamic plan pages.)

- [ ] **Step 1: Write the failing test** — `apps/web/tests/unit/history.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { splitPlansForTier } from "../../lib/history";

const plans = ["p1", "p2", "p3", "p4", "p5"];

describe("splitPlansForTier", () => {
  it("free sees the latest 2 and counts the rest as locked", () => {
    const { visible, lockedCount } = splitPlansForTier(plans, "free");
    expect(visible).toEqual(["p1", "p2"]);
    expect(lockedCount).toBe(3);
  });
  it("free with few plans locks nothing", () => {
    expect(splitPlansForTier(["p1"], "free")).toEqual({
      visible: ["p1"],
      lockedCount: 0,
    });
  });
  it("pro sees everything", () => {
    expect(splitPlansForTier(plans, "pro")).toEqual({
      visible: plans,
      lockedCount: 0,
    });
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `pnpm --filter @weektable/web test`
Expected: FAIL — cannot resolve `../../lib/history`.

- [ ] **Step 3: Implement the helper** — `apps/web/lib/history.ts`:

```ts
import { FREE_LIMITS, type SubscriptionTier } from "@weektable/shared";

/** Free tier sees only the newest FREE_LIMITS.planHistory plans. */
export function splitPlansForTier<T>(
  plans: T[],
  tier: SubscriptionTier,
): { visible: T[]; lockedCount: number } {
  if (tier === "pro") return { visible: plans, lockedCount: 0 };
  const visible = plans.slice(0, FREE_LIMITS.planHistory);
  return { visible, lockedCount: plans.length - visible.length };
}
```

Run: `pnpm --filter @weektable/web test` — Expected: PASS.

- [ ] **Step 4: Latest-plan redirects** — `apps/web/app/plans/latest/route.ts`:

```ts
import { NextResponse } from "next/server";
import { getSessionId } from "@/lib/session";
import { getOrCreateDemoUser } from "@/lib/demo-store";
import { splitPlansForTier } from "@/lib/history";

export async function GET(req: Request) {
  const user = getOrCreateDemoUser(await getSessionId());
  const { visible } = splitPlansForTier(user.plans, user.tier);
  const dest = visible[0] ? `/plans/${visible[0].id}` : "/dashboard";
  return NextResponse.redirect(new URL(dest, req.url));
}
```

`apps/web/app/plans/latest/list/route.ts` is identical except the destination line:

```ts
  const dest = visible[0] ? `/plans/${visible[0].id}/list` : "/dashboard";
```

- [ ] **Step 5: Account page** — `apps/web/app/account/page.tsx`:

```tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppNav } from "@/components/app-nav";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Me {
  email: string;
  tier: string;
  onboarding: { displayName?: string } | null;
}

export default function AccountPage() {
  const [me, setMe] = useState<Me | null>(null);

  async function load() {
    const res = await fetch("/api/me");
    if (res.ok) setMe(await res.json());
  }

  useEffect(() => {
    load();
  }, []);

  async function setTier(tier: "free" | "pro") {
    await fetch("/api/me/tier", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier }),
    });
    await load();
  }

  return (
    <div className="min-h-screen bg-stone-50 pb-24 md:pb-8">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <span className="text-xs font-semibold tracking-[0.2em] text-emerald-900">
            WEEKTABLE
          </span>
          <AppNav />
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8">
        <h1 className="weektable-display text-3xl font-semibold">Account</h1>
        {!me ? (
          <p className="text-stone-400">Loading account…</p>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Profile</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-stone-700">
                <p>
                  {me.onboarding?.displayName ?? "Chef"} · {me.email}
                </p>
                <p>
                  Plan:{" "}
                  <Badge
                    className={
                      me.tier === "pro" ? "bg-emerald-100 text-emerald-900" : ""
                    }
                  >
                    {me.tier.toUpperCase()}
                  </Badge>
                </p>
                <div className="pt-2">
                  {me.tier === "free" ? (
                    <Button onClick={() => setTier("pro")}>Simulate Pro</Button>
                  ) : (
                    <Button variant="outline" onClick={() => setTier("free")}>
                      Back to Free
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Settings</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>
                  <Link href="/onboarding" className="text-emerald-900 underline">
                    Edit kitchen preferences
                  </Link>
                </p>
                <p>
                  <Link href="/pricing" className="text-emerald-900 underline">
                    Pricing &amp; Pro
                  </Link>
                </p>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
```

- [ ] **Step 6: Five-tab nav** — replace `apps/web/components/app-nav.tsx` with:

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const links = [
  {
    href: "/dashboard",
    label: "Home",
    isActive: (p: string) => p.startsWith("/dashboard"),
  },
  {
    href: "/plans/latest",
    label: "Plan",
    isActive: (p: string) => p.startsWith("/plans") && !p.endsWith("/list"),
  },
  {
    href: "/plans/latest/list",
    label: "List",
    isActive: (p: string) => p.startsWith("/plans") && p.endsWith("/list"),
  },
  {
    href: "/pantry",
    label: "Pantry",
    isActive: (p: string) => p.startsWith("/pantry"),
  },
  {
    href: "/account",
    label: "Account",
    isActive: (p: string) => p.startsWith("/account"),
  },
];

export function AppNav() {
  const pathname = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur md:static md:border-0 md:bg-transparent">
      <div className="mx-auto flex max-w-6xl items-center justify-around gap-1 px-2 py-2 md:justify-end md:py-0">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={cn(
              "rounded-full px-3 py-2 text-sm font-medium",
              l.isActive(pathname)
                ? "bg-emerald-900 text-white"
                : "text-stone-600 hover:bg-stone-100",
            )}
          >
            {l.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
```

- [ ] **Step 7: Verify manually + commit**

Run: `pnpm dev` → all five tabs navigate; Plan/List land on the newest plan (or dashboard when none); Account toggles tier; onboarding link works.

```powershell
git add apps/web/lib/history.ts apps/web/tests/unit/history.test.ts apps/web/app/plans/latest apps/web/app/account/page.tsx apps/web/components/app-nav.tsx
git commit -m "feat(web): five-tab nav, latest-plan redirects, account page"
```

---

### Task 10: Server-enforced Free history limit + locked dashboard rows

**Files:**
- Modify: `apps/web/app/api/me/route.ts`
- Modify: `apps/web/app/api/plans/[id]/route.ts`, `apps/web/app/api/plans/[id]/list/route.ts`
- Modify: `apps/web/app/dashboard/page.tsx` (locked rows only; full visual pass comes later)

**Interfaces:**
- Consumes: `splitPlansForTier` (Task 9), `FREE_LIMITS` from `@weektable/shared`.
- Produces: `/api/me` response gains `lockedPlanCount: number` and only lists visible plans. Older-plan requests on Free return **403** `{ error, code: "HISTORY_LOCKED" }`.

- [ ] **Step 1: `/api/me` returns visible plans + locked count** — in `apps/web/app/api/me/route.ts` add the import:

```ts
import { splitPlansForTier } from "@/lib/history";
```

and replace the `plans:` mapping in the JSON with:

```ts
    ...(() => {
      const { visible, lockedCount } = splitPlansForTier(user.plans, user.tier);
      return {
        plans: visible.map((p) => ({
          id: p.id,
          weekStart: p.weekStart,
          status: p.status,
          weekSummary: p.weekSummary,
          mealCount: p.meals.length,
        })),
        lockedPlanCount: lockedCount,
      };
    })(),
```

- [ ] **Step 2: 403 older plans on Free** — in both `apps/web/app/api/plans/[id]/route.ts` and `apps/web/app/api/plans/[id]/list/route.ts` (GET **and** PATCH in the list route), add the imports:

```ts
import { FREE_LIMITS } from "@weektable/shared";
```

and directly after the existing `if (!plan) { … 404 … }` block insert:

```ts
  const planIndex = user.plans.findIndex((p) => p.id === id);
  if (user.tier !== "pro" && planIndex >= FREE_LIMITS.planHistory) {
    return NextResponse.json(
      {
        error: "This plan is in your archive. Upgrade to Pro to unlock full history.",
        code: "HISTORY_LOCKED",
      },
      { status: 403 },
    );
  }
```

- [ ] **Step 3: Locked rows on the dashboard** — in `apps/web/app/dashboard/page.tsx`:

Add `lockedPlanCount: number;` to the `MeResponse` interface.

Directly after the closing `</ul>` of the plans list (inside the same `<section>`), insert:

```tsx
          {me.lockedPlanCount > 0 && (
            <ul className="mt-3 space-y-3">
              {Array.from({ length: me.lockedPlanCount }).map((_, i) => (
                <li key={`locked-${i}`}>
                  <Link
                    href="/pricing"
                    className="flex items-center justify-between rounded-2xl border border-dashed border-stone-300 bg-stone-100/60 p-4 text-stone-500 transition hover:border-emerald-800/40"
                  >
                    <span className="flex items-center gap-2">
                      <span aria-hidden>🔒</span> Archived week
                    </span>
                    <span className="text-sm font-medium text-emerald-900">
                      Upgrade to unlock full history
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
```

- [ ] **Step 4: Verify + commit**

Run: `pnpm --filter @weektable/web test` — Expected: PASS.
Manual: as Pro generate 3 plans, switch to Free → dashboard shows 2 plans + 1 locked row; opening the old plan URL directly shows the 403 error body.

```powershell
git add apps/web/app/api/me/route.ts "apps/web/app/api/plans/[id]/route.ts" "apps/web/app/api/plans/[id]/list/route.ts" apps/web/app/dashboard/page.tsx
git commit -m "feat(web): server-enforced free history limit with locked rows"
```

---

### Task 11: Generation overlay ("AI at work")

**Files:**
- Create: `apps/web/components/generation-overlay.tsx`
- Modify: `apps/web/app/dashboard/page.tsx` (generate flow)

**Interfaces:**
- Produces: `<GenerationOverlay status={"working" | "done"} />` — purely presentational; the dashboard owns timing/navigation. Errors (quota, network) do NOT use the overlay — they dismiss it and reuse the dashboard's existing amber banner (which already has the "Simulate Pro now" shortcut).
- Timing contract: stage copy runs 1200/1400/1600 ms (= 4200 ms of theater; the spec's "~4–6 s"); a fast demo API waits out the remainder, a slow Gemini call holds the last stage pulsing. `done` shows "Your week is set." for ~700 ms before navigation.

- [ ] **Step 1: Component** — `apps/web/components/generation-overlay.tsx`:

```tsx
"use client";

import { useEffect, useState } from "react";

const STAGES = [
  "Reading your kitchen profile",
  "Balancing budget & nutrition",
  "Drafting your 21 meals",
  "Building your shopping list",
];
const STAGE_MS = [1200, 1400, 1600];

export function GenerationOverlay({ status }: { status: "working" | "done" }) {
  const [stage, setStage] = useState(0);

  useEffect(() => {
    if (status !== "working" || stage >= STAGES.length - 1) return;
    const t = setTimeout(() => setStage((s) => s + 1), STAGE_MS[stage] ?? 1400);
    return () => clearTimeout(t);
  }, [stage, status]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-stone-50/95 backdrop-blur-sm"
      role="status"
      aria-live="polite"
    >
      <p className="text-xs font-semibold tracking-[0.25em] text-emerald-900">
        WEEKTABLE
      </p>
      {status === "done" ? (
        <p className="weektable-display mt-6 text-3xl font-semibold text-stone-900">
          Your week is set.
        </p>
      ) : (
        <>
          <p
            className={`weektable-display mt-6 text-2xl font-semibold text-stone-900 ${
              stage === STAGES.length - 1 ? "animate-pulse" : ""
            }`}
          >
            {STAGES[stage]}…
          </p>
          <div className="mt-6 flex gap-2">
            {STAGES.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 w-8 rounded-full transition-colors duration-500 ${
                  i <= stage ? "bg-emerald-900" : "bg-stone-200"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Wire the dashboard** — in `apps/web/app/dashboard/page.tsx`:

Add the import:

```tsx
import { GenerationOverlay } from "@/components/generation-overlay";
```

Replace the `const [generating, setGenerating] = useState(false);` line with:

```tsx
  const [genStatus, setGenStatus] = useState<null | "working" | "done">(null);
```

Replace the whole `generate()` function with:

```tsx
  async function generate() {
    setGenStatus("working");
    setError(null);
    const startedAt = Date.now();
    try {
      const res = await fetch("/api/jobs/weekly-plan", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setGenStatus(null);
        setError(data.error ?? "Generation failed");
        return;
      }
      const remaining = Math.max(0, 4200 - (Date.now() - startedAt));
      setTimeout(() => {
        setGenStatus("done");
        setTimeout(() => router.push(`/plans/${data.mealPlanId}`), 700);
      }, remaining);
    } catch {
      setGenStatus(null);
      setError("Network error");
    }
  }
```

Replace the generate button with:

```tsx
            <Button
              onClick={generate}
              disabled={genStatus !== null || !me.quota.canCreateWeeklyPlan}
            >
              {genStatus ? "Building your week…" : "Generate this week"}
            </Button>
```

And render the overlay as the first child inside the top-level `<div className="min-h-screen …">`:

```tsx
      {genStatus && <GenerationOverlay status={genStatus} />}
```

- [ ] **Step 3: Verify + commit**

Manual: generate → four stages advance, "Your week is set." beat, then the plan opens. As Free with quota used: error lands in the amber banner (no overlay stuck open). Kill the dev server mid-generate to see the network-error path clear the overlay.

```powershell
git add apps/web/components/generation-overlay.tsx apps/web/app/dashboard/page.tsx
git commit -m "feat(web): staged generation overlay for the AI moment"
```

---

### Task 12: Visual foundation — Fraunces, color tokens, motion utilities

**Files:**
- Modify: `apps/web/app/layout.tsx`
- Modify: `apps/web/app/globals.css`
- Modify: `apps/web/components/ui/button.tsx`
- Modify: `apps/web/components/app-nav.tsx`, `apps/web/components/generation-overlay.tsx` (accent swap only)

**Interfaces:**
- Produces Tailwind color utilities `forest`, `forest-deep`, `terracotta`, `cream` (via `@theme`), the `weektable-display` serif face, and CSS utility classes `wt-lift`, `wt-checkable`, `wt-checkable-done` used by Tasks 13–15.

- [ ] **Step 1: Load Fraunces** — in `apps/web/app/layout.tsx`, change the font import block to:

```tsx
import { Fraunces, Geist, Geist_Mono } from "next/font/google";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});
```

and the body className to:

```tsx
        className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} min-h-screen antialiased`}
```

- [ ] **Step 2: Tokens + display face + motion** — replace `apps/web/app/globals.css` with:

```css
@import "tailwindcss";

:root {
  --background: #faf9f7;
  --foreground: #1c1917;
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --font-sans: var(--font-geist-sans);
  --color-forest: #1e3d2f;
  --color-forest-deep: #14291f;
  --color-terracotta: #c05f33;
  --color-cream: #f4efe6;
}

body {
  background: var(--background);
  color: var(--foreground);
  font-family: var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif;
}

/* Premium editorial feel */
.weektable-display {
  font-family: var(--font-fraunces), Georgia, "Times New Roman", serif;
  font-feature-settings: "ss01" on;
  letter-spacing: -0.01em;
}

/* Hover lift for cards/rows */
.wt-lift {
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}
.wt-lift:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px -12px rgb(28 25 23 / 0.18);
}

/* Animated strike-through for shopping checkoffs */
.wt-checkable {
  background-image: linear-gradient(currentColor, currentColor);
  background-size: 0% 1px;
  background-position: 0 55%;
  background-repeat: no-repeat;
  transition: background-size 0.35s ease, color 0.3s ease;
}
.wt-checkable-done {
  background-size: 100% 1px;
}
```

- [ ] **Step 3: Accent swap in shared components**

`apps/web/components/ui/button.tsx` — in `buttonVariants`, change the base string's ring to `focus-visible:ring-forest` and the `default` variant to:

```ts
        default: "bg-forest text-stone-50 hover:bg-forest-deep",
```

`apps/web/components/app-nav.tsx` — active tab classes become `"bg-forest text-white"`.

`apps/web/components/generation-overlay.tsx` — replace `text-emerald-900` with `text-forest` and `bg-emerald-900` with `bg-forest`.

- [ ] **Step 4: Verify + commit**

Run: `pnpm --filter @weektable/web build`
Expected: builds clean; dev server shows serif display headlines and deep-green buttons/tabs. (If the build machine is offline, `next/font` falls back per its built-in behavior — the serif fallback stack keeps headlines styled.)

```powershell
git add apps/web/app/layout.tsx apps/web/app/globals.css apps/web/components/ui/button.tsx apps/web/components/app-nav.tsx apps/web/components/generation-overlay.tsx
git commit -m "feat(web): Fraunces display face, forest/terracotta tokens, motion utilities"
```

---

### Task 13: Plate tiles (zero-asset meal art) on plan + recipe pages

**Files:**
- Create: `apps/web/components/plate-tile.tsx`
- Modify: `apps/web/app/plans/[id]/page.tsx`, `apps/web/app/recipes/[id]/page.tsx`

**Interfaces:**
- Consumes: `hashString` from `@weektable/ai`; tokens from Task 12.
- Produces: `<PlateTile title={string} hint?={string} size?={"sm"|"md"|"lg"} className?={string} />` — deterministic gradient + food glyph per title. Task 15 reuses it on the landing mosaic and dashboard rows.

- [ ] **Step 1: Component** — `apps/web/components/plate-tile.tsx`:

```tsx
import { hashString } from "@weektable/ai";
import { cn } from "@/lib/utils";

const GRADIENTS: [string, string][] = [
  ["#f6e8d8", "#eac9a8"],
  ["#e9efe4", "#c9d8bd"],
  ["#f9e3dc", "#efc0ae"],
  ["#eef0e0", "#d8ddb6"],
  ["#f7ead9", "#e6cdb0"],
  ["#e7ecec", "#c4d4d2"],
  ["#f8e7e0", "#ecc6b8"],
  ["#eff0e2", "#d9dcc0"],
  ["#f4e9db", "#e2ccae"],
  ["#eaeee6", "#ccd9c4"],
];

const GLYPHS: [RegExp, string][] = [
  [/salmon|fish|tuna|cod|tilapia/i, "🐟"],
  [/shrimp/i, "🦐"],
  [/taco|burrito|quesadilla|tortilla/i, "🌮"],
  [/pasta|spaghetti|ziti|alfredo|noodle/i, "🍝"],
  [/pancake|waffle/i, "🥞"],
  [/egg|frittata|omelet|scramble/i, "🍳"],
  [/yogurt|parfait|smoothie|oat/i, "🥣"],
  [/toast|bagel|sandwich|club|pita|wrap/i, "🥪"],
  [/salad|caprese|greens/i, "🥗"],
  [/soup|stew|chili|curry|risotto/i, "🍲"],
  [/pork|chop|bacon/i, "🥓"],
  [/beef|steak|burger|sirloin/i, "🥩"],
  [/chicken|turkey/i, "🍗"],
  [/bean|chickpea|tofu|lentil|veggie|vegetable|pepper/i, "🥦"],
  [/rice|teriyaki|stir|bowl/i, "🍛"],
];

const SIZES = {
  sm: "h-10 w-10 rounded-xl text-lg",
  md: "h-14 w-14 rounded-2xl text-2xl",
  lg: "h-24 w-24 rounded-3xl text-4xl",
} as const;

export function PlateTile({
  title,
  hint = "",
  size = "md",
  className,
}: {
  title: string;
  hint?: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const [from, to] = GRADIENTS[hashString(title) % GRADIENTS.length];
  const haystack = `${title} ${hint}`;
  const glyph = GLYPHS.find(([re]) => re.test(haystack))?.[1] ?? "🍽️";
  return (
    <div
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center shadow-inner",
        SIZES[size],
        className,
      )}
      style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      <span className="drop-shadow-sm">{glyph}</span>
    </div>
  );
}
```

- [ ] **Step 2: Plan board cards** — in `apps/web/app/plans/[id]/page.tsx`, add the import `import { PlateTile } from "@/components/plate-tile";` and replace the recipe branch of each meal block (the fragment holding the title `Link` and the meta `<p>`) with:

```tsx
                      <>
                        <div className="mt-1 flex items-start gap-3">
                          <PlateTile size="sm" title={m.recipe.title} />
                          <div className="min-w-0">
                            <Link
                              href={`/recipes/${m.recipe.id}`}
                              className="block font-medium text-forest hover:underline"
                            >
                              {m.recipe.title}
                            </Link>
                            <p className="mt-1 text-xs text-stone-500">
                              {m.recipe.prepMin + m.recipe.cookMin} min · ~
                              {m.recipe.nutrition.calories} kcal ·{" "}
                              {m.recipe.nutrition.proteinG}g protein
                            </p>
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {(
                            [
                              ["swap", "Swap"],
                              ["cheaper", "Cheaper"],
                              ["faster", "Faster"],
                              ["higher_protein", "Protein"],
                            ] as const
                          ).map(([mode, label]) => (
                            <Button
                              key={mode}
                              size="sm"
                              variant="outline"
                              disabled={busy !== null}
                              onClick={() => act(m.id, mode)}
                            >
                              {busy === m.id + mode ? "…" : label}
                            </Button>
                          ))}
                        </div>
                      </>
```

- [ ] **Step 3: Recipe header** — in `apps/web/app/recipes/[id]/page.tsx`, add the same `PlateTile` import and replace the header `<div>` (title + badges) with:

```tsx
        <div className="flex items-start gap-5">
          <PlateTile
            size="lg"
            title={recipe.title}
            hint={recipe.ingredients.map((i) => i.name).join(" ")}
          />
          <div>
            <h1 className="weektable-display text-3xl font-semibold">
              {recipe.title}
            </h1>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge>Prep {recipe.prepMin}m</Badge>
              <Badge>Cook {recipe.cookMin}m</Badge>
              <Badge>{recipe.servings} servings</Badge>
            </div>
          </div>
        </div>
```

- [ ] **Step 4: Verify + commit**

Manual: plan board shows a distinct tile per meal (stable across reloads); recipe page shows the large tile.

```powershell
git add apps/web/components/plate-tile.tsx "apps/web/app/plans/[id]/page.tsx" "apps/web/app/recipes/[id]/page.tsx"
git commit -m "feat(web): deterministic plate-tile meal art"
```

---

### Task 14: Chip inputs + stepper polish in onboarding

**Files:**
- Create: `apps/web/components/chip-input.tsx`
- Modify: `apps/web/app/onboarding/page.tsx`

**Interfaces:**
- Produces: `<ChipInput value={string[]} onChange={(v: string[]) => void} placeholder?={string} />`. Onboarding keeps posting the exact same payload shape (`allergies`/`dislikedIngredients`/`cuisines` as `string[]`).

- [ ] **Step 1: Component** — `apps/web/components/chip-input.tsx`:

```tsx
"use client";

import { useState } from "react";

interface ChipInputProps {
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
}

export function ChipInput({ value, onChange, placeholder }: ChipInputProps) {
  const [draft, setDraft] = useState("");

  function commit() {
    const v = draft.trim().replace(/,+$/, "").trim();
    setDraft("");
    if (!v) return;
    if (value.some((x) => x.toLowerCase() === v.toLowerCase())) return;
    onChange([...value, v]);
  }

  return (
    <div className="flex min-h-10 w-full flex-wrap items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-2 py-1.5 focus-within:ring-2 focus-within:ring-forest">
      {value.map((chip) => (
        <span
          key={chip}
          className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-sm text-stone-800"
        >
          {chip}
          <button
            type="button"
            aria-label={`Remove ${chip}`}
            className="text-stone-400 hover:text-stone-700"
            onClick={() => onChange(value.filter((x) => x !== chip))}
          >
            ×
          </button>
        </span>
      ))}
      <input
        className="min-w-24 flex-1 border-0 bg-transparent px-1 py-1 text-sm outline-none placeholder:text-stone-400"
        value={draft}
        placeholder={value.length === 0 ? placeholder : undefined}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            commit();
          } else if (e.key === "Backspace" && draft === "" && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={commit}
      />
    </div>
  );
}
```

- [ ] **Step 2: Rewire onboarding** — in `apps/web/app/onboarding/page.tsx`:

Add `import { ChipInput } from "@/components/chip-input";`.

Replace the three string states with arrays:

```tsx
  const [allergies, setAllergies] = useState<string[]>([]);
  const [dislikes, setDislikes] = useState<string[]>([]);
  const [cuisines, setCuisines] = useState<string[]>([
    "Italian",
    "Mexican",
    "American",
  ]);
```

In `submit()`, the body fields become direct arrays (pantry keeps `splitCsv`):

```tsx
          allergies,
          dislikedIngredients: dislikes,
          cuisines,
```

Replace the allergy/dislike inputs in the `diet` step with:

```tsx
      <div className="space-y-2">
        <Label>Allergies</Label>
        <ChipInput
          value={allergies}
          onChange={setAllergies}
          placeholder="Type and press Enter — e.g. peanut"
        />
        <p className="text-xs text-stone-500">
          Meals containing these are always excluded.
        </p>
      </div>
      <div className="space-y-2">
        <Label>Disliked ingredients</Label>
        <ChipInput
          value={dislikes}
          onChange={setDislikes}
          placeholder="e.g. cilantro"
        />
      </div>
```

Replace the cuisines input in the `taste` step with:

```tsx
      <div className="space-y-2">
        <Label>Favorite cuisines</Label>
        <ChipInput value={cuisines} onChange={setCuisines} placeholder="e.g. Thai" />
      </div>
```

Replace the `Step {n} of {m}` paragraph with a stepper:

```tsx
        <p className="text-sm text-stone-500">
          Step {step + 1} of {steps.length}
        </p>
        <div className="mt-3 flex gap-2">
          {steps.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                i <= step ? "bg-forest" : "bg-stone-200"
              }`}
            />
          ))}
        </div>
```

- [ ] **Step 3: Verify + commit**

Manual: chips add on Enter/comma, remove on × and backspace; finishing onboarding then generating respects a chip-entered allergy (e.g. add `chicken` → no chicken meals). Run `pnpm --filter @weektable/web test` — PASS.

```powershell
git add apps/web/components/chip-input.tsx apps/web/app/onboarding/page.tsx
git commit -m "feat(web): chip inputs + progress stepper in onboarding"
```

---

### Task 15: Screen polish sweep (frontend-design pass)

**Files:**
- Create: `apps/web/components/skeleton.tsx`
- Modify: `apps/web/app/page.tsx`, `apps/web/app/dashboard/page.tsx`, `apps/web/app/plans/[id]/page.tsx`, `apps/web/app/plans/[id]/list/page.tsx`, `apps/web/app/login/page.tsx`, `apps/web/app/pricing/page.tsx`, `apps/web/components/site-header.tsx`

**Process note:** invoke the `frontend-design:frontend-design` skill before this task's UI work; the items below are the binding contract, the skill drives the craft. No new dependencies; CSS-only motion.

**Interfaces:**
- Consumes: `PlateTile` (Task 13), `wt-lift`/`wt-checkable`/tokens (Task 12).
- Produces: `<Skeleton className?={string} />` shared loading primitive.

- [ ] **Step 1: Skeleton primitive** — `apps/web/components/skeleton.tsx`:

```tsx
import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cn("animate-pulse rounded-xl bg-stone-200/70", className)} />
  );
}
```

- [ ] **Step 2: Landing (`app/page.tsx`)** — contract:
  - Hero keeps "Your week, set." + subline; brand eyebrow becomes `text-forest`.
  - Add a plate-tile mosaic beside/below the hero — a `grid grid-cols-3 gap-3 max-w-md` of six `<PlateTile size="md">` with titles: `"Sheet Pan Salmon & Broccoli"`, `"Coconut Chickpea Curry"`, `"Blueberry Oat Pancakes"`, `"Turkey Taco Skillet"`, `"Creamy Mushroom Risotto"`, `"Thai Peanut Noodles"` — each wrapped in a `wt-lift` white card with the meal name in `text-xs text-stone-600`.
  - Feature cards get `wt-lift`.

- [ ] **Step 3: Dashboard (`app/dashboard/page.tsx`)** — contract:
  - Loading state: replace the "Loading your kitchen…" div with a header bar + three `Skeleton` cards (`h-28`) and a `Skeleton h-40` list block inside the normal page chrome.
  - Empty state (no plans, none locked): a centered card with a `PlateTile size="lg" title="Your first week"`, headline "Nothing planned yet", subline "Generate your first week — it takes about five seconds.", and a primary Generate button (same `generate()`).
  - Plan rows: add `wt-lift` and a `PlateTile size="sm"` derived from `p.weekSummary` (title prop = `p.weekStart`, hint = `p.weekSummary`).
  - Accent sweep: `text-emerald-900`/`bg-emerald-*` classes on this page become `text-forest`/forest equivalents; the Pro badge tint becomes `bg-cream text-forest`.

- [ ] **Step 4: Plan board (`app/plans/[id]/page.tsx`)** — contract:
  - Desktop ≥ `xl`: true 7-column board — change the day grid to `grid gap-3 md:grid-cols-2 xl:grid-cols-7`; day cards stay stacked cards below `xl`.
  - Loading state: 7 `Skeleton h-64` columns in the same grid.
  - Day header shows the weekday label with `weektable-display`; meal-count badge only below `xl`.
  - Meal cards get `wt-lift`.

- [ ] **Step 5: Shopping list (`app/plans/[id]/list/page.tsx`)** — contract:
  - Item name span classes become: `` `wt-checkable ${item.checked ? "wt-checkable-done text-stone-400" : "font-medium text-stone-900"}` `` (replaces `line-through`).
  - Loading state: three `Skeleton h-40` section cards.
  - Section titles get a small `text-terracotta` count chip (e.g. `produce · 6`).
  - Store buttons row unchanged functionally.

- [ ] **Step 6: Login, pricing, site header** — contract:
  - `site-header.tsx` + `login/page.tsx` + `pricing/page.tsx`: brand marks and accent links `text-emerald-900` → `text-forest`; primary CTAs already restyled via Button; pricing's Pro card border becomes `border-forest/30` with a `bg-cream` header band; add `wt-lift` to pricing tier cards.
  - Login card: add one-line reassurance under the form: "Demo session — any email works, nothing is stored."

- [ ] **Step 7: Verify + commit**

Run: `pnpm --filter @weektable/web build` — Expected: clean build.
Manual: click through landing → login → dashboard (loading skeletons, empty state on a fresh session) → generate → plan board at mobile and ≥1280px widths → list checkoff animation → pricing/login. No horizontal scroll on mobile widths; no remaining `emerald` classes on swept screens (`grep -r "emerald" apps/web/app apps/web/components` returns only files outside this sweep, ideally none).

```powershell
git add apps/web/components/skeleton.tsx apps/web/app/page.tsx apps/web/app/dashboard/page.tsx "apps/web/app/plans/[id]/page.tsx" "apps/web/app/plans/[id]/list/page.tsx" apps/web/app/login/page.tsx apps/web/app/pricing/page.tsx apps/web/components/site-header.tsx
git commit -m "feat(web): editorial polish pass — skeletons, empty states, 7-day board, strike animation"
```

---

### Task 16: Final verification, README, merge

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Full test + build sweep**

```powershell
pnpm --filter @weektable/shared build; pnpm --filter @weektable/ai build
pnpm test
pnpm build
```

Expected: every package's tests PASS; production build succeeds.

- [ ] **Step 2: Manual walkthrough (spec §5)** — with `pnpm dev`:

1. Fresh session → onboarding with a `peanut` allergy chip → generate twice → two different weeks, neither containing peanut.
2. Swap a breakfast → replacement is a breakfast not already in the plan; two pre-checked list items stay checked; prices unchanged for surviving items.
3. Pantry: add `rice` → next generated plan's list marks rice "have at home". Free cap message at 30.
4. Free tier: after 1 plan the Generate button disables with the quota banner; Simulate Pro unlocks; back to Free with 3+ plans shows 2 + locked rows; deep-linking an archived plan URL is refused.
5. All five nav tabs land correctly on mobile width; generation overlay plays its four stages → "Your week is set."

- [ ] **Step 3: README** — in the "This monorepo implements **P0 + P1**" list, append:

```markdown
- Pantry page (Free cap 30) feeding "have at home" on lists
- Five-tab app nav (Home · Plan · List · Pantry · Account) + Account page
- Free history limit (last 2 plans) with locked archive rows
- Staged generation overlay; seeded 32-meal demo bank with persona-aware variety and honest cheaper/faster/protein swaps
```

```powershell
git add README.md
git commit -m "docs: document shine-round surfaces"
```

- [ ] **Step 4: Merge** — use the superpowers:finishing-a-development-branch skill:

```powershell
git checkout master
git merge --no-ff feature/shine -m "merge: shine round — demo polish + P1 gap fill"
pnpm test
```

Expected: fast merge (no other work on master), tests green on master.

---

## Plan self-review (2026-07-10)

| Check | Result |
|-------|--------|
| Spec coverage | A1→Task 6, A2→Tasks 2+7, A3→Task 7, A4→Tasks 3–5+7 (route context), B1→Task 11, B2→Tasks 1+8, B3→Task 9, B4→Tasks 9–10, Part C→Tasks 12–15, §5 testing→per-task tests + Task 16, §6 delivery→Task 1 branch + Task 16 merge. No gaps. |
| Placeholders | None — every code step carries the full code; Task 15 is contract-style by design with its primitives given in full (spec: "Implementation is driven by the frontend-design skill; the commitments below are the contract"). |
| Type consistency | `seed?: number` on `MealPlanGenerationInput` (Tasks 5→7); `MealVariationInput.currentMeal/excludeTitles/seed` (Tasks 5→7); `VariationOptions` (Tasks 4→5); `splitPlansForTier` (Tasks 9→10); `quotaWeekKey`/`normalizeQuotaWeek` (Task 6 routes); `PlateTile` props (Tasks 13→15); `FREE_LIMITS.planHistory/pantryItems` reused, no duplicate constants. |
| Deliberate spec refinement | A3's "keep estCents" is implemented as "recompute deterministically" (identical when quantity is unchanged, honest when it changed) — noted in Task 7. |








