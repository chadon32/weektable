import type { SubscriptionTier } from "./enums.js";

export type PreferenceGoals =
  | "family_ease"
  | "macros"
  | "budget"
  | "variety"
  | "time";

export interface OnboardingPayload {
  displayName: string;
  householdSize: number;
  allergies: string[];
  dislikedIngredients: string[];
  cuisines: string[];
  spiceLevel: number;
  cookingStyle: string;
  budgetCentsWeek: number;
  maxCookMinutes: number;
  goals: PreferenceGoals[];
  location: string;
  calorieTarget?: number;
  macroTargets?: {
    proteinG?: number;
    carbsG?: number;
    fatG?: number;
  };
}

export interface QuotaSnapshot {
  tier: SubscriptionTier;
  weeklyPlansUsed: number;
  swapsUsed: number;
  canCreateWeeklyPlan: boolean;
  canSwapMeal: boolean;
}
