import { describe, it, expect } from "vitest";
import { hashString, mulberry32 } from "./rng.js";

describe("hashString", () => {
  it("is deterministic and unsigned", () => {
    expect(hashString("weektable")).toBe(hashString("weektable"));
    expect(hashString("weektable")).toBeGreaterThanOrEqual(0);
    expect(hashString("a")).not.toBe(hashString("b"));
  });
});

describe("mulberry32", () => {
  it("same seed same sequence, different seed different sequence", () => {
    const a1 = mulberry32(42);
    const a2 = mulberry32(42);
    const b = mulberry32(43);
    const seqA1 = [a1(), a1(), a1()];
    const seqA2 = [a2(), a2(), a2()];
    const seqB = [b(), b(), b()];
    expect(seqA1).toEqual(seqA2);
    expect(seqA1).not.toEqual(seqB);
    for (const v of seqA1) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
