import { describe, it, expect } from "vitest";
import { estimateIngredientCents } from "./pricing.js";

describe("estimateIngredientCents", () => {
  it("prices known ingredients linearly per unit", () => {
    expect(estimateIngredientCents("chicken breast", 8, "oz")).toBe(248); // 31¢/oz
    expect(estimateIngredientCents("rice", 1, "cup")).toBe(40);
    expect(estimateIngredientCents("rice", 2, "cup")).toBe(80);
  });
  it("longest match wins (chicken breast ≠ chicken thighs)", () => {
    expect(estimateIngredientCents("chicken thighs", 8, "oz")).toBe(200); // 25¢/oz
  });
  it("is stable for unknown ingredients", () => {
    const a = estimateIngredientCents("dragonfruit salsa", 1, "cup");
    const b = estimateIngredientCents("dragonfruit salsa", 1, "cup");
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(25);
    expect(a).toBeLessThanOrEqual(2500);
  });
  it("clamps extremes", () => {
    expect(estimateIngredientCents("salmon", 1000, "oz")).toBe(2500);
    expect(estimateIngredientCents("salt", 0.1, "tsp")).toBe(25);
  });
  it("never uses Math.random (same value across many calls)", () => {
    const vals = new Set(
      Array.from({ length: 20 }, () =>
        estimateIngredientCents("mystery fruit", 3, "whole"),
      ),
    );
    expect(vals.size).toBe(1);
  });
});
