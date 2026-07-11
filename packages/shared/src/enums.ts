export type SubscriptionTier = "free" | "pro";

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export type MealPlanStatus =
  | "draft"
  | "generating"
  | "ready"
  | "archived"
  | "failed";

export type AiJobType =
  | "weekly_plan"
  | "meal_swap"
  | "meal_variation"
  | "shopping_rebuild"
  | "fridge_vision"
  | "recipe_image"
  | "leftover_optimize"
  | "preference_update";

export type AiJobStatus = "queued" | "running" | "completed" | "failed";

export type StoreSection =
  | "produce"
  | "dairy"
  | "meat"
  | "seafood"
  | "bakery"
  | "frozen"
  | "pantry"
  | "beverages"
  | "other";
