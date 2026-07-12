import { NextResponse } from "next/server";
import { getAIProvider, hashString, mealContainsAllergen } from "@weektable/ai";
import { canSwapMeal } from "@weektable/shared";
import { getSessionId } from "@/lib/session";
import {
  getOrCreateDemoUser,
  normalizeQuotaWeek,
  replaceMealRecipe,
  saveDemoUser,
} from "@/lib/demo-store";
import { isPlanIndexLocked, HISTORY_LOCKED_BODY } from "@/lib/history";
import { z } from "zod";

const BodySchema = z.object({
  planId: z.string(),
  mealId: z.string(),
  mode: z.enum(["swap", "cheaper", "faster", "higher_protein"]),
});

export async function POST(req: Request) {
  const parsed = BodySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  const { planId, mealId, mode } = parsed.data;
  const sessionId = await getSessionId();
  const user = getOrCreateDemoUser(sessionId);
  normalizeQuotaWeek(user);

  if (!user.onboarding) {
    return NextResponse.json({ error: "No preferences" }, { status: 400 });
  }
  if (!canSwapMeal(user.swapsUsed, user.tier)) {
    return NextResponse.json(
      {
        error: "Free swap limit reached (3 / week). Upgrade to Pro.",
        code: "QUOTA_SWAP",
      },
      { status: 403 },
    );
  }

  const plan = user.plans.find((p) => p.id === planId);
  const meal = plan?.meals.find((m) => m.id === mealId);
  if (!plan || !meal) {
    return NextResponse.json({ error: "Meal not found" }, { status: 404 });
  }
  const planIndex = user.plans.findIndex((p) => p.id === planId);
  if (isPlanIndexLocked(planIndex, user.tier)) {
    return NextResponse.json(HISTORY_LOCKED_BODY, { status: 403 });
  }
  const current = user.recipes[meal.recipeId];
  if (!current) {
    return NextResponse.json({ error: "Recipe not found" }, { status: 404 });
  }

  const excludeTitles = plan.meals
    .map((m) => user.recipes[m.recipeId]?.title)
    .filter((t): t is string => Boolean(t));
  const currentMeal = {
    mealType: meal.mealType as "breakfast" | "lunch" | "dinner" | "snack",
    title: current.title,
    prepMin: current.prepMin,
    cookMin: current.cookMin,
    servings: current.servings,
    instructions: current.instructions,
    nutrition: current.nutrition,
    ingredients: current.ingredients,
  };
  const seed = hashString(`${planId}:${mealId}:${mode}:${user.swapsUsed}`);

  try {
    const provider = getAIProvider();
    let variation = await provider.generateMealVariation({
      currentMealTitle: current.title,
      preferences: user.onboarding,
      variation: mode,
      currentMeal,
      excludeTitles,
      seed,
    });
    if (mealContainsAllergen(variation, user.onboarding.allergies)) {
      variation = await provider.generateMealVariation({
        currentMealTitle: current.title,
        preferences: user.onboarding,
        variation: mode,
        currentMeal,
        excludeTitles,
        seed: seed + 1,
      });
      if (mealContainsAllergen(variation, user.onboarding.allergies)) {
        return NextResponse.json(
          { error: "Variation violated allergies; try again" },
          { status: 422 },
        );
      }
    }
    const recipeId = replaceMealRecipe(user, planId, mealId, variation);
    return NextResponse.json({ recipeId, mealId, planId });
  } catch (e) {
    saveDemoUser(user);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Swap failed" },
      { status: 500 },
    );
  }
}
