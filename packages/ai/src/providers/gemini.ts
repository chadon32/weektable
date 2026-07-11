import { google } from "@ai-sdk/google";
import { generateObject } from "ai";
import {
  PlannedMealSchema,
  WeeklyMealPlanSchema,
  type PlannedMeal,
  type WeeklyMealPlan,
} from "../schemas/meal-plan.js";
import type { AIProvider, MealPlanGenerationInput } from "../provider.js";
import {
  buildMealPlannerSystemPrompt,
  buildMealPlannerUserPrompt,
} from "../prompts/meal-planner.js";

export function createGeminiProvider(): AIProvider {
  const modelId = process.env.AI_MODEL ?? "gemini-2.0-flash";

  return {
    async generateWeeklyPlan(
      input: MealPlanGenerationInput,
    ): Promise<WeeklyMealPlan> {
      const { object } = await generateObject({
        model: google(modelId),
        schema: WeeklyMealPlanSchema,
        system: buildMealPlannerSystemPrompt(),
        prompt: buildMealPlannerUserPrompt(input),
      });
      return object;
    },
    async generateMealVariation({
      currentMealTitle,
      preferences,
      variation,
    }): Promise<PlannedMeal> {
      const { object } = await generateObject({
        model: google(modelId),
        schema: PlannedMealSchema,
        system: buildMealPlannerSystemPrompt(),
        prompt: `Create a ${variation} replacement for the meal titled "${currentMealTitle}". Preferences JSON: ${JSON.stringify(preferences)}. Respect allergies strictly.`,
      });
      return object;
    },
  };
}
