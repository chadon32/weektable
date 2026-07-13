import { describe, it, expect } from "vitest";
import type { OnboardingPayload } from "@weektable/shared";
import {
  buildDemoWeeklyPlan,
  buildDemoMealVariation,
  mealTotalCents,
} from "./demo-plan.js";
import { MEAL_BANK } from "./meal-bank.js";
import { mealContainsAllergen } from "./allergen-filter.js";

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

describe("fallback safety", () => {
  it("★ fallback never leaks banned terms", () => {
    const allergies = ["egg", "yogurt"];
    const dislikedIngredients = ["oat", "tofu", "bagel", "flour"];
    const banned = [...allergies, ...dislikedIngredients];
    const p = prefs({ allergies, dislikedIngredients });

    // Premise: this ban list blocks every bank breakfast, so pickForType
    // must fall through to the sanitized fallback for every seed below.
    const breakfastBank = MEAL_BANK.filter((m) => m.mealType === "breakfast");
    expect(breakfastBank.length).toBeGreaterThan(0);
    expect(breakfastBank.every((m) => mealContainsAllergen(m, banned))).toBe(
      true,
    );

    for (let seed = 1; seed <= 25; seed++) {
      const plan = buildDemoWeeklyPlan(p, seed);
      expect(allMeals(plan)).toHaveLength(21);

      const breakfasts = plan.days.map(
        (d) => d.meals.find((m) => m.mealType === "breakfast")!,
      );
      // A single repeated title (instead of the normal 3-distinct rotation)
      // confirms every day fell back to the singleton sanitized fallback.
      expect(new Set(breakfasts.map((m) => m.title)).size).toBe(1);

      for (const meal of breakfasts) {
        const hay = [meal.title, ...meal.ingredients.map((i) => i.name)]
          .join(" ")
          .toLowerCase();
        for (const term of banned) {
          expect(hay).not.toContain(term);
        }
      }
    }
  });

  it("snack variation doesn't crash and stays a snack", () => {
    const result = buildDemoMealVariation("Some Snack", "swap", {
      currentMeal: {
        mealType: "snack",
        title: "Some Snack",
        prepMin: 5,
        cookMin: 0,
        servings: 2,
        instructions: ["a", "b", "c"],
        nutrition: { calories: 200, proteinG: 5, carbsG: 30, fatG: 6 },
        ingredients: [{ name: "crackers", quantity: 10, unit: "pieces" }],
      },
      allergies: ["peanut"],
      seed: 3,
    });
    expect(result.mealType).toBe("snack");
    const hay = [result.title, ...result.ingredients.map((i) => i.name)]
      .join(" ")
      .toLowerCase();
    expect(hay).not.toContain("peanut");
  });

  it("★ fallback instructions never name banned foods", () => {
    const allergies = ["egg", "yogurt"];
    const dislikedIngredients = ["oat", "tofu", "bagel", "flour"];
    const banned = [...allergies, ...dislikedIngredients];
    const p = prefs({ allergies, dislikedIngredients });
    for (let seed = 1; seed <= 10; seed++) {
      const plan = buildDemoWeeklyPlan(p, seed);
      for (const day of plan.days) {
        const breakfast = day.meals.find((m) => m.mealType === "breakfast")!;
        expect(breakfast.instructions.length).toBeGreaterThanOrEqual(3);
        const hay = breakfast.instructions.join(" ").toLowerCase();
        for (const term of banned) {
          expect(hay).not.toContain(term);
        }
      }
    }
  });

  it("replaces instructions when only a step (not title/ingredients) names a banned term", () => {
    // These bans empty the bank's breakfast pool but leave the fallback's
    // title and ingredients untouched; only the step "…until creamy." matches.
    const p = prefs({
      allergies: ["egg", "milk", "tofu", "bagel", "greek yogurt", "creamy"],
    });
    const plan = buildDemoWeeklyPlan(p, 4);
    const breakfast = plan.days[0].meals.find(
      (m) => m.mealType === "breakfast",
    )!;
    expect(breakfast.ingredients.length).toBeGreaterThan(0);
    const hay = breakfast.instructions.join(" ").toLowerCase();
    expect(hay).not.toContain("creamy");
  });

  it("ignores empty/whitespace ban entries instead of throwing", () => {
    const p = prefs({
      allergies: ["", "  ", "egg", "yogurt"],
      dislikedIngredients: ["oat", "tofu", "bagel", "flour"],
    });
    const plan = buildDemoWeeklyPlan(p, 2);
    expect(allMeals(plan)).toHaveLength(21);
    const breakfast = plan.days[0].meals.find(
      (m) => m.mealType === "breakfast",
    )!;
    const hay = [
      breakfast.title,
      ...breakfast.ingredients.map((i) => i.name),
      ...breakfast.instructions,
    ]
      .join(" ")
      .toLowerCase();
    for (const term of ["egg", "yogurt", "oat", "tofu", "bagel", "flour"]) {
      expect(hay).not.toContain(term);
    }
  });

  it("pathological full ban throws (never serves allergens)", () => {
    const p = prefs({
      allergies: ["egg", "yogurt"],
      dislikedIngredients: [
        "oat",
        "tofu",
        "bagel",
        "flour",
        "banana",
        "honey",
        "greens",
        "rice",
        "potato",
        "olive oil",
      ],
    });
    expect(() => buildDemoWeeklyPlan(p, 1)).toThrow(/allergen-safe/);
  });
});
