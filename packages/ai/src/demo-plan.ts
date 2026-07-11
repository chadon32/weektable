import type { OnboardingPayload } from "@weektable/shared";
import type { PlannedMeal, WeeklyMealPlan } from "./schemas/meal-plan.js";

function meal(
  mealType: PlannedMeal["mealType"],
  title: string,
  extras: Partial<PlannedMeal> = {},
): PlannedMeal {
  return {
    mealType,
    title,
    prepMin: 10,
    cookMin: 20,
    servings: 2,
    instructions: [
      "Prep ingredients.",
      "Cook according to recipe.",
      "Season to taste and serve.",
    ],
    nutrition: { calories: 450, proteinG: 28, carbsG: 40, fatG: 16 },
    ingredients: [
      { name: "olive oil", quantity: 1, unit: "tbsp" },
      { name: "garlic", quantity: 2, unit: "cloves" },
      { name: "salt", quantity: 0.5, unit: "tsp" },
    ],
    ...extras,
  };
}

/** Deterministic sample week for demo mode / offline fallback. */
export function buildDemoWeeklyPlan(
  preferences?: Partial<OnboardingPayload>,
): WeeklyMealPlan {
  const servings = preferences?.householdSize ?? 2;
  const days = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    meals: [
      meal("breakfast", "Greek Yogurt Parfait", {
        servings,
        prepMin: 5,
        cookMin: 0,
        ingredients: [
          { name: "greek yogurt", quantity: 1, unit: "cup" },
          { name: "berries", quantity: 0.5, unit: "cup" },
          { name: "granola", quantity: 0.25, unit: "cup" },
        ],
        nutrition: { calories: 320, proteinG: 20, carbsG: 38, fatG: 8 },
      }),
      meal("lunch", "Lemon Herb Chicken Bowl", {
        servings,
        ingredients: [
          { name: "chicken breast", quantity: 8, unit: "oz" },
          { name: "rice", quantity: 1, unit: "cup" },
          { name: "spinach", quantity: 2, unit: "cups" },
          { name: "lemon", quantity: 1, unit: "whole" },
        ],
        nutrition: { calories: 520, proteinG: 42, carbsG: 48, fatG: 14 },
      }),
      meal("dinner", dayOfWeek % 2 === 0 ? "Sheet Pan Salmon" : "Turkey Taco Skillet", {
        servings,
        cookMin: Math.min(preferences?.maxCookMinutes ?? 30, 30),
        ingredients:
          dayOfWeek % 2 === 0
            ? [
                { name: "salmon", quantity: 12, unit: "oz" },
                { name: "broccoli", quantity: 2, unit: "cups" },
                { name: "potato", quantity: 2, unit: "whole" },
                { name: "olive oil", quantity: 2, unit: "tbsp" },
              ]
            : [
                { name: "ground turkey", quantity: 1, unit: "lb" },
                { name: "tortilla", quantity: 6, unit: "pieces" },
                { name: "tomato", quantity: 2, unit: "whole" },
                { name: "onion", quantity: 1, unit: "whole" },
                { name: "cheddar cheese", quantity: 0.5, unit: "cup" },
              ],
        nutrition: { calories: 580, proteinG: 38, carbsG: 42, fatG: 22 },
      }),
    ],
  }));

  return {
    weekSummary: `Demo week for ${preferences?.displayName ?? "you"} — balanced, ${preferences?.location ?? "seasonal"}-friendly meals under ${preferences?.maxCookMinutes ?? 30} minutes.`,
    days,
  };
}

export function buildDemoMealVariation(
  currentMealTitle: string,
  variation: "cheaper" | "faster" | "higher_protein" | "swap",
): PlannedMeal {
  const titles: Record<string, string> = {
    cheaper: `Budget ${currentMealTitle}`,
    faster: `15-Min ${currentMealTitle}`,
    higher_protein: `High-Protein ${currentMealTitle}`,
    swap: `New: Herb Chickpea Bowl`,
  };
  return meal("dinner", titles[variation] ?? `Updated ${currentMealTitle}`, {
    cookMin: variation === "faster" ? 12 : 25,
    nutrition: {
      calories: 500,
      proteinG: variation === "higher_protein" ? 45 : 30,
      carbsG: 40,
      fatG: 14,
    },
    ingredients: [
      { name: "chickpeas", quantity: 1, unit: "can" },
      { name: "spinach", quantity: 2, unit: "cups" },
      { name: "rice", quantity: 1, unit: "cup" },
      { name: "feta cheese", quantity: 0.25, unit: "cup" },
    ],
  });
}
