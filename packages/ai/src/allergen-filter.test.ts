import { describe, it, expect } from "vitest";
import { filterAllergensFromPlan } from "./allergen-filter.js";
import type { WeeklyMealPlan } from "./schemas/meal-plan.js";

const basePlan: WeeklyMealPlan = {
  weekSummary: "test",
  days: [
    {
      dayOfWeek: 1,
      meals: [
        {
          mealType: "dinner",
          title: "Peanut Stir Fry",
          prepMin: 10,
          cookMin: 15,
          servings: 2,
          instructions: ["Cook"],
          nutrition: { calories: 500, proteinG: 20, carbsG: 40, fatG: 20 },
          ingredients: [
            { name: "peanut butter", quantity: 2, unit: "tbsp" },
            { name: "rice", quantity: 1, unit: "cup" },
          ],
        },
      ],
    },
  ],
};

describe("filterAllergensFromPlan", () => {
  it("flags peanut when allergy is peanut", () => {
    const result = filterAllergensFromPlan(basePlan, ["peanut"]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.violations.length).toBeGreaterThan(0);
  });

  it("passes when no allergens match", () => {
    const result = filterAllergensFromPlan(basePlan, ["shellfish"]);
    expect(result.ok).toBe(true);
  });

  it("passes with empty allergies", () => {
    const result = filterAllergensFromPlan(basePlan, []);
    expect(result.ok).toBe(true);
  });
});
