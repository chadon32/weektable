import { describe, it, expect } from "vitest";
import { startOfUtcWeek, buildQuotaSnapshot } from "../../lib/quotas";

describe("startOfUtcWeek", () => {
  it("returns a Monday UTC", () => {
    // 2026-07-08 is Wednesday
    const start = startOfUtcWeek(new Date("2026-07-08T15:00:00Z"));
    expect(start.getUTCDay()).toBe(1);
  });
});

describe("buildQuotaSnapshot", () => {
  it("blocks free after one plan", () => {
    const q = buildQuotaSnapshot("free", 1, 0);
    expect(q.canCreateWeeklyPlan).toBe(false);
    expect(q.canSwapMeal).toBe(true);
  });
  it("allows pro always", () => {
    const q = buildQuotaSnapshot("pro", 20, 40);
    expect(q.canCreateWeeklyPlan).toBe(true);
    expect(q.canSwapMeal).toBe(true);
  });
});
