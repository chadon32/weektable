import { describe, it, expect } from "vitest";
import { canCreateWeeklyPlan, canSwapMeal, canAddPantryItem, FREE_LIMITS } from "./limits.js";

describe("canCreateWeeklyPlan", () => {
  it("allows free user with 0 plans this week", () => {
    expect(canCreateWeeklyPlan(0, "free")).toBe(true);
  });
  it("blocks free user at weekly cap", () => {
    expect(canCreateWeeklyPlan(FREE_LIMITS.weeklyPlansPerWeek, "free")).toBe(
      false,
    );
  });
  it("allows pro unlimited", () => {
    expect(canCreateWeeklyPlan(100, "pro")).toBe(true);
  });
});

describe("canSwapMeal", () => {
  it("allows free user under swap cap", () => {
    expect(canSwapMeal(2, "free")).toBe(true);
  });
  it("blocks free user at swap cap", () => {
    expect(canSwapMeal(FREE_LIMITS.swapsPerWeek, "free")).toBe(false);
  });
  it("allows pro unlimited swaps", () => {
    expect(canSwapMeal(50, "pro")).toBe(true);
  });
});

describe("canAddPantryItem", () => {
  it("allows free under the cap", () => {
    expect(canAddPantryItem(0, "free")).toBe(true);
    expect(canAddPantryItem(29, "free")).toBe(true);
  });
  it("blocks free at the cap", () => {
    expect(canAddPantryItem(30, "free")).toBe(false);
    expect(canAddPantryItem(31, "free")).toBe(false);
  });
  it("always allows pro", () => {
    expect(canAddPantryItem(500, "pro")).toBe(true);
  });
});
