import { describe, it, expect } from "vitest";
import { splitPlansForTier } from "../../lib/history";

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
