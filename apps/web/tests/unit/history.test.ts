import { describe, it, expect } from "vitest";
import { splitPlansForTier, isPlanIndexLocked } from "../../lib/history";

const plans = ["p1", "p2", "p3", "p4", "p5"];

describe("splitPlansForTier", () => {
  it("free sees the latest 2 and counts the rest as locked", () => {
    const { visible, lockedCount } = splitPlansForTier(plans, "free");
    expect(visible).toEqual(["p1", "p2"]);
    expect(lockedCount).toBe(3);
  });
  it("free with few plans locks nothing", () => {
    expect(splitPlansForTier(["p1"], "free")).toEqual({
      visible: ["p1"],
      lockedCount: 0,
    });
  });
  it("pro sees everything", () => {
    expect(splitPlansForTier(plans, "pro")).toEqual({
      visible: plans,
      lockedCount: 0,
    });
  });
});

describe("isPlanIndexLocked", () => {
  it("free tier: indexes within the visible window are unlocked", () => {
    expect(isPlanIndexLocked(0, "free")).toBe(false);
    expect(isPlanIndexLocked(1, "free")).toBe(false);
  });
  it("free tier: indexes at or beyond the limit are locked", () => {
    expect(isPlanIndexLocked(2, "free")).toBe(true);
    expect(isPlanIndexLocked(5, "free")).toBe(true);
  });
  it("pro tier: never locked, no matter the index", () => {
    expect(isPlanIndexLocked(99, "pro")).toBe(false);
  });
});
