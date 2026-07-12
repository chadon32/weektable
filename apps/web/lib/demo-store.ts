import type { OnboardingPayload, SubscriptionTier } from "@weektable/shared";
import type { PlannedMeal, WeeklyMealPlan } from "@weektable/ai";
import { guessStoreSection } from "@weektable/ai";
import { startOfUtcWeek } from "./quotas";

export interface DemoRecipe {
  id: string;
  title: string;
  instructions: string[];
  prepMin: number;
  cookMin: number;
  servings: number;
  nutrition: PlannedMeal["nutrition"];
  ingredients: PlannedMeal["ingredients"];
}

export interface DemoMeal {
  id: string;
  dayOfWeek: number;
  mealType: string;
  recipeId: string;
  servings: number;
}

export interface DemoShoppingItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  section: string;
  estCents: number;
  checked: boolean;
  haveAtHome: boolean;
}

export interface DemoPlan {
  id: string;
  weekStart: string;
  status: "generating" | "ready" | "failed";
  weekSummary: string;
  meals: DemoMeal[];
  shoppingListId: string;
  errorMessage?: string;
}

export interface DemoJob {
  id: string;
  type: string;
  status: "queued" | "running" | "completed" | "failed";
  progress: number;
  mealPlanId?: string;
  error?: string;
}

export interface DemoState {
  userId: string;
  email: string;
  tier: SubscriptionTier;
  quotaWeekKey: string;
  onboarding?: OnboardingPayload;
  onboardingComplete: boolean;
  plans: DemoPlan[];
  recipes: Record<string, DemoRecipe>;
  shoppingLists: Record<string, DemoShoppingItem[]>;
  jobs: Record<string, DemoJob>;
  weeklyPlansUsed: number;
  swapsUsed: number;
  pantry: string[];
}

const globalKey = "__weektable_demo_store__";

function store(): Map<string, DemoState> {
  const g = globalThis as unknown as Record<string, Map<string, DemoState>>;
  if (!g[globalKey]) g[globalKey] = new Map();
  return g[globalKey];
}

export function getOrCreateDemoUser(sessionId: string): DemoState {
  const s = store();
  let user = s.get(sessionId);
  if (!user) {
    user = {
      userId: sessionId,
      email: "demo@weektable.app",
      tier: "free",
      quotaWeekKey: currentWeekKey(),
      onboardingComplete: false,
      plans: [],
      recipes: {},
      shoppingLists: {},
      jobs: {},
      weeklyPlansUsed: 0,
      swapsUsed: 0,
      pantry: [],
    };
    s.set(sessionId, user);
  }
  return user;
}

export function saveDemoUser(user: DemoState) {
  store().set(user.userId, user);
}

function currentWeekKey(now = new Date()): string {
  return startOfUtcWeek(now).toISOString().slice(0, 10);
}

/**
 * Weekly quota rollover: on a new UTC week (Monday start), zero the
 * counters. Missing key (older in-process sessions) counts as a new week.
 */
export function normalizeQuotaWeek(user: DemoState, now = new Date()): DemoState {
  const key = currentWeekKey(now);
  if (user.quotaWeekKey !== key) {
    user.quotaWeekKey = key;
    user.weeklyPlansUsed = 0;
    user.swapsUsed = 0;
    saveDemoUser(user);
  }
  return user;
}

function id(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function persistWeeklyPlan(
  user: DemoState,
  plan: WeeklyMealPlan,
  weekStart: string,
): { planId: string; jobId: string } {
  const planId = id("plan");
  const listId = id("list");
  const meals: DemoMeal[] = [];
  const agg = new Map<string, DemoShoppingItem>();

  for (const day of plan.days) {
    for (const m of day.meals) {
      const recipeId = id("recipe");
      user.recipes[recipeId] = {
        id: recipeId,
        title: m.title,
        instructions: m.instructions,
        prepMin: m.prepMin,
        cookMin: m.cookMin,
        servings: m.servings,
        nutrition: m.nutrition,
        ingredients: m.ingredients,
      };
      meals.push({
        id: id("meal"),
        dayOfWeek: day.dayOfWeek,
        mealType: m.mealType,
        recipeId,
        servings: m.servings,
      });
      for (const ing of m.ingredients) {
        const key = ing.name.toLowerCase();
        const existing = agg.get(key);
        const haveAtHome = user.pantry.some((p) =>
          p.toLowerCase().includes(key) || key.includes(p.toLowerCase()),
        );
        if (existing) {
          existing.quantity += ing.quantity;
        } else {
          agg.set(key, {
            id: id("item"),
            name: ing.name,
            quantity: ing.quantity,
            unit: ing.unit,
            section: guessStoreSection(ing.name),
            estCents: Math.round(200 + Math.random() * 600),
            checked: false,
            haveAtHome,
          });
        }
      }
    }
  }

  user.shoppingLists[listId] = Array.from(agg.values());
  user.plans.unshift({
    id: planId,
    weekStart,
    status: "ready",
    weekSummary: plan.weekSummary,
    meals,
    shoppingListId: listId,
  });
  user.weeklyPlansUsed += 1;

  const jobId = id("job");
  user.jobs[jobId] = {
    id: jobId,
    type: "weekly_plan",
    status: "completed",
    progress: 100,
    mealPlanId: planId,
  };
  saveDemoUser(user);
  return { planId, jobId };
}

export function replaceMealRecipe(
  user: DemoState,
  planId: string,
  mealId: string,
  planned: PlannedMeal,
): string {
  const plan = user.plans.find((p) => p.id === planId);
  if (!plan) throw new Error("Plan not found");
  const meal = plan.meals.find((m) => m.id === mealId);
  if (!meal) throw new Error("Meal not found");

  const recipeId = id("recipe");
  user.recipes[recipeId] = {
    id: recipeId,
    title: planned.title,
    instructions: planned.instructions,
    prepMin: planned.prepMin,
    cookMin: planned.cookMin,
    servings: planned.servings,
    nutrition: planned.nutrition,
    ingredients: planned.ingredients,
  };
  meal.recipeId = recipeId;
  meal.servings = planned.servings;

  // rebuild shopping list
  const agg = new Map<string, DemoShoppingItem>();
  for (const m of plan.meals) {
    const r = user.recipes[m.recipeId];
    if (!r) continue;
    for (const ing of r.ingredients) {
      const key = ing.name.toLowerCase();
      const existing = agg.get(key);
      if (existing) existing.quantity += ing.quantity;
      else {
        agg.set(key, {
          id: id("item"),
          name: ing.name,
          quantity: ing.quantity,
          unit: ing.unit,
          section: guessStoreSection(ing.name),
          estCents: Math.round(200 + Math.random() * 600),
          checked: false,
          haveAtHome: user.pantry.some((p) =>
            p.toLowerCase().includes(key),
          ),
        });
      }
    }
  }
  user.shoppingLists[plan.shoppingListId] = Array.from(agg.values());
  user.swapsUsed += 1;
  saveDemoUser(user);
  return recipeId;
}
