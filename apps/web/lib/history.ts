import { FREE_LIMITS, type SubscriptionTier } from "@weektable/shared";

/** Free tier sees only the newest FREE_LIMITS.planHistory plans. */
export function splitPlansForTier<T>(
  plans: T[],
  tier: SubscriptionTier,
): { visible: T[]; lockedCount: number } {
  if (tier === "pro") return { visible: plans, lockedCount: 0 };
  const visible = plans.slice(0, FREE_LIMITS.planHistory);
  return { visible, lockedCount: plans.length - visible.length };
}
