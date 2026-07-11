import { describe, it, expect } from "vitest";
import { guessStoreSection } from "./store-section.js";

describe("guessStoreSection", () => {
  it("maps dairy", () => {
    expect(guessStoreSection("whole milk")).toBe("dairy");
  });
  it("maps produce", () => {
    expect(guessStoreSection("baby spinach")).toBe("produce");
  });
  it("maps meat", () => {
    expect(guessStoreSection("chicken breast")).toBe("meat");
  });
  it("defaults to other", () => {
    expect(guessStoreSection("mystery item xyz")).toBe("other");
  });
});
