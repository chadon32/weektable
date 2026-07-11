import {
  canCreateWeeklyPlan,
  canSwapMeal,
  type QuotaSnapshot,
  type SubscriptionTier,
} from "@weektable/shared";

export function startOfUtcWeek(d: Date): Date {
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = date.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  date.setUTCDate(date.getUTCDate() + diff);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

export function buildQuotaSnapshot(
  tier: SubscriptionTier,
  weeklyPlansUsed: number,
  swapsUsed: number,
): QuotaSnapshot {
  return {
    tier,
    weeklyPlansUsed,
    swapsUsed,
    canCreateWeeklyPlan: canCreateWeeklyPlan(weeklyPlansUsed, tier),
    canSwapMeal: canSwapMeal(swapsUsed, tier),
  };
}
