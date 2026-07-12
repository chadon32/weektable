import { describe, it, expect } from "vitest";
import type { PlannedMeal, WeeklyMealPlan } from "@weektable/ai";
import { estimateIngredientCents } from "@weektable/ai";
import {
  getOrCreateDemoUser,
  normalizeQuotaWeek,
  persistWeeklyPlan,
  replaceMealRecipe,
} from "../../lib/demo-store";

describe("normalizeQuotaWeek", () => {
  it("initializes new users with the current week key", () => {
    const user = getOrCreateDemoUser("quota-fresh");
    normalizeQuotaWeek(user, new Date("2026-07-10T12:00:00Z"));
    expect(user.quotaWeekKey).toBe("2026-07-06"); // Monday of that week
  });

  it("resets counters when the week rolls over", () => {
    const user = getOrCreateDemoUser("quota-rollover");
    user.quotaWeekKey = "2026-06-29";
    user.weeklyPlansUsed = 1;
    user.swapsUsed = 3;
    normalizeQuotaWeek(user, new Date("2026-07-10T12:00:00Z"));
    expect(user.quotaWeekKey).toBe("2026-07-06");
    expect(user.weeklyPlansUsed).toBe(0);
    expect(user.swapsUsed).toBe(0);
  });

  it("does not reset within the same week", () => {
    const user = getOrCreateDemoUser("quota-same-week");
    normalizeQuotaWeek(user, new Date("2026-07-06T00:30:00Z"));
    user.weeklyPlansUsed = 1;
    user.swapsUsed = 2;
    normalizeQuotaWeek(user, new Date("2026-07-12T23:00:00Z")); // Sunday, same week
    expect(user.weeklyPlansUsed).toBe(1);
    expect(user.swapsUsed).toBe(2);
  });

  it("treats a missing key as a different week", () => {
    const user = getOrCreateDemoUser("quota-missing");
    // simulate a pre-upgrade in-memory session
    (user as { quotaWeekKey?: string }).quotaWeekKey = undefined;
    user.swapsUsed = 2;
    normalizeQuotaWeek(user, new Date("2026-07-10T12:00:00Z"));
    expect(user.quotaWeekKey).toBe("2026-07-06");
    expect(user.swapsUsed).toBe(0);
  });
});

const pm = (
  title: string,
  ingredients: { name: string; quantity: number; unit: string }[],
): PlannedMeal => ({
  mealType: "dinner",
  title,
  prepMin: 10,
  cookMin: 20,
  servings: 2,
  instructions: ["Prep.", "Cook.", "Serve."],
  nutrition: { calories: 500, proteinG: 30, carbsG: 40, fatG: 20 },
  ingredients,
});

describe("shopping list build + rebuild", () => {
  const miniPlan: WeeklyMealPlan = {
    weekSummary: "test week",
    days: [
      {
        dayOfWeek: 0,
        meals: [
          pm("Chicken Rice", [
            { name: "rice", quantity: 1, unit: "cup" },
            { name: "chicken breast", quantity: 8, unit: "oz" },
          ]),
        ],
      },
      {
        dayOfWeek: 1,
        meals: [
          pm("Veg Rice", [
            { name: "rice", quantity: 1, unit: "cup" },
            { name: "broccoli", quantity: 2, unit: "cups" },
          ]),
        ],
      },
    ],
  };

  it("aggregates quantities and prices deterministically", () => {
    const user = getOrCreateDemoUser("list-build");
    persistWeeklyPlan(user, miniPlan, "2026-07-06");
    const plan = user.plans[0];
    const items = user.shoppingLists[plan.shoppingListId];
    const rice = items.find((i) => i.name === "rice")!;
    expect(rice.quantity).toBe(2);
    expect(rice.estCents).toBe(estimateIngredientCents("rice", 2, "cup"));
    const chicken = items.find((i) => i.name === "chicken breast")!;
    expect(chicken.estCents).toBe(
      estimateIngredientCents("chicken breast", 8, "oz"),
    );
  });

  it("preserves checked/haveAtHome/id for surviving items across a swap", () => {
    const user = getOrCreateDemoUser("list-merge");
    persistWeeklyPlan(user, miniPlan, "2026-07-06");
    const plan = user.plans[0];
    const before = user.shoppingLists[plan.shoppingListId];
    const riceBefore = before.find((i) => i.name === "rice")!;
    const chickenBefore = before.find((i) => i.name === "chicken breast")!;
    riceBefore.checked = true;
    chickenBefore.haveAtHome = true;

    replaceMealRecipe(
      user,
      plan.id,
      plan.meals[1].id, // swap "Veg Rice"
      pm("Tofu Rice", [
        { name: "rice", quantity: 1, unit: "cup" },
        { name: "tofu", quantity: 8, unit: "oz" },
      ]),
    );

    const after = user.shoppingLists[plan.shoppingListId];
    const rice = after.find((i) => i.name === "rice")!;
    expect(rice.checked).toBe(true);
    expect(rice.id).toBe(riceBefore.id);
    expect(rice.quantity).toBe(2);
    expect(rice.estCents).toBe(riceBefore.estCents); // same qty → same price
    expect(after.find((i) => i.name === "chicken breast")!.haveAtHome).toBe(true);
    expect(after.find((i) => i.name === "broccoli")).toBeUndefined();
    const tofu = after.find((i) => i.name === "tofu")!;
    expect(tofu.checked).toBe(false);
    expect(tofu.haveAtHome).toBe(false);
  });
});
