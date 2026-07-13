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
