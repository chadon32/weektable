import { z } from "zod";

export const IngredientSchema = z.object({
  name: z.string(),
  quantity: z.number().nonnegative(),
  unit: z.string(),
  optional: z.boolean().optional(),
});

export const PlannedMealSchema = z.object({
  mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  title: z.string(),
  prepMin: z.number().int().nonnegative(),
  cookMin: z.number().int().nonnegative(),
  servings: z.number().int().positive(),
  instructions: z.array(z.string()).min(1),
  nutrition: z.object({
    calories: z.number(),
    proteinG: z.number(),
    carbsG: z.number(),
    fatG: z.number(),
  }),
  ingredients: z.array(IngredientSchema).min(1),
});

export const WeeklyMealPlanSchema = z.object({
  weekSummary: z.string(),
  days: z
    .array(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        meals: z.array(PlannedMealSchema).min(1),
      }),
    )
    .min(1)
    .max(7),
});

export type WeeklyMealPlan = z.infer<typeof WeeklyMealPlanSchema>;
export type PlannedMeal = z.infer<typeof PlannedMealSchema>;
