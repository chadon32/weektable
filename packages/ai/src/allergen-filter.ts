import type { WeeklyMealPlan } from "./schemas/meal-plan.js";

export function filterAllergensFromPlan(
  plan: WeeklyMealPlan,
  allergies: string[],
):
  | { ok: true; plan: WeeklyMealPlan }
  | { ok: false; violations: string[] } {
  const normalized = allergies
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean);
  if (normalized.length === 0) return { ok: true, plan };

  const violations: string[] = [];
  for (const day of plan.days) {
    for (const meal of day.meals) {
      const haystacks = [
        meal.title,
        ...meal.ingredients.map((i) => i.name),
      ].map((s) => s.toLowerCase());
      for (const allergen of normalized) {
        if (haystacks.some((h) => h.includes(allergen))) {
          violations.push(`${meal.title}: contains "${allergen}"`);
        }
      }
    }
  }
  if (violations.length) return { ok: false, violations };
  return { ok: true, plan };
}

export function mealContainsAllergen(
  meal: { title: string; ingredients: { name: string }[] },
  allergies: string[],
): boolean {
  const normalized = allergies
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean);
  const haystacks = [
    meal.title,
    ...meal.ingredients.map((i) => i.name),
  ].map((s) => s.toLowerCase());
  return normalized.some((a) => haystacks.some((h) => h.includes(a)));
}
