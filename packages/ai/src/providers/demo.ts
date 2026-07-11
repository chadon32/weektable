import type { AIProvider } from "../provider.js";
import {
  buildDemoMealVariation,
  buildDemoWeeklyPlan,
} from "../demo-plan.js";

export function createDemoProvider(): AIProvider {
  return {
    async generateWeeklyPlan(input) {
      return buildDemoWeeklyPlan(input.preferences);
    },
    async generateMealVariation({ currentMealTitle, variation }) {
      return buildDemoMealVariation(currentMealTitle, variation);
    },
  };
}
