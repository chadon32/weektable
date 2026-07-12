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

/** True when the plan at this index (newest-first) is archived for the tier. */
export function isPlanIndexLocked(
  index: number,
  tier: SubscriptionTier,
): boolean {
  return tier !== "pro" && index >= FREE_LIMITS.planHistory;
}

export const HISTORY_LOCKED_BODY = {
  error: "This plan is in your archive. Upgrade to Pro to unlock full history.",
  code: "HISTORY_LOCKED",
} as const;
