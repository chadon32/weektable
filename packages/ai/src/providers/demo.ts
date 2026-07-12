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
