import type { SubscriptionTier } from "./enums.js";

export const PRO_PRICE_MONTHLY_CENTS = 1500;
export const PRO_PRICE_YEARLY_CENTS = 14400;

export const FREE_LIMITS = {
  weeklyPlansPerWeek: 1,
  swapsPerWeek: 3,
  planHistory: 2,
  pantryItems: 30,
  fridgeVisionTrials: 1,
} as const;

export function canCreateWeeklyPlan(
  weeklyPlanCountThisWeek: number,
  tier: SubscriptionTier,
): boolean {
  if (tier === "pro") return true;
  return weeklyPlanCountThisWeek < FREE_LIMITS.weeklyPlansPerWeek;
}

export function canSwapMeal(
  swapCountThisWeek: number,
  tier: SubscriptionTier,
): boolean {
  if (tier === "pro") return true;
  return swapCountThisWeek < FREE_LIMITS.swapsPerWeek;
}

export function canAddPantryItem(
  currentCount: number,
  tier: SubscriptionTier,
): boolean {
  if (tier === "pro") return true;
  return currentCount < FREE_LIMITS.pantryItems;
}
