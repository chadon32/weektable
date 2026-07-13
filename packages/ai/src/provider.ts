import type { OnboardingPayload } from "@weektable/shared";
import type { PlannedMeal, WeeklyMealPlan } from "./schemas/meal-plan.js";
import { createGeminiProvider } from "./providers/gemini.js";
import { createDemoProvider } from "./providers/demo.js";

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

export function getAIProvider(): AIProvider {
  const provider = process.env.AI_PROVIDER ?? "gemini";
  const hasGeminiKey = Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY);
  const forceDemo =
    process.env.NEXT_PUBLIC_DEMO_MODE === "true" ||
    process.env.DEMO_MODE === "true";

  if (forceDemo || provider === "demo" || !hasGeminiKey) {
    return createDemoProvider();
  }

  switch (provider) {
    case "gemini":
      return createGeminiProvider();
    default:
      throw new Error(`Unsupported AI_PROVIDER: ${provider}`);
  }
}
