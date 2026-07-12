import { describe, it, expect } from "vitest";
import {
  getOrCreateDemoUser,
  normalizeQuotaWeek,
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
