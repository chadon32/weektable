import type { MealPlanGenerationInput } from "../provider.js";

export function buildMealPlannerSystemPrompt(): string {
  return `You are Weektable's meal planning chef. Create practical, delicious weekly plans.
HARD RULES:
- Never include ingredients matching user allergies (any form or related foods).
- Respect budget, cook time, dislikes, and household size (scale servings).
- Prefer pantry items when listed.
- Nutrition fields are estimates only — never claim medical accuracy.
- Include breakfast, lunch, and dinner for each of 7 days (dayOfWeek 0=Sunday through 6=Saturday). Optional snacks.
- Keep cook times under the user's max when possible.
- Output must match the provided JSON schema exactly.`;
}

export function buildMealPlannerUserPrompt(
  input: MealPlanGenerationInput,
): string {
  return JSON.stringify(
    {
      weekStart: input.weekStartIso,
      preferences: input.preferences,
      pantry: input.pantryNames,
      variationHint: input.variationHint ?? null,
    },
    null,
    2,
  );
}
