import { describe, it, expect } from "vitest";
import { MEAL_BANK } from "./meal-bank.js";

const byType = (t: string) => MEAL_BANK.filter((m) => m.mealType === t);
const totalMin = (m: { prepMin: number; cookMin: number }) =>
  m.prepMin + m.cookMin;

describe("MEAL_BANK integrity", () => {
  it("has enough meals per type", () => {
    expect(byType("breakfast").length).toBeGreaterThanOrEqual(8);
    expect(byType("lunch").length).toBeGreaterThanOrEqual(10);
    expect(byType("dinner").length).toBeGreaterThanOrEqual(14);
  });
  it("titles are unique and non-empty", () => {
    const titles = MEAL_BANK.map((m) => m.title);
    expect(new Set(titles).size).toBe(titles.length);
    for (const t of titles) expect(t.length).toBeGreaterThan(3);
  });
  it("every entry is complete and 2-serving based", () => {
    for (const m of MEAL_BANK) {
      expect(m.servings).toBe(2);
      expect(m.instructions.length).toBeGreaterThanOrEqual(3);
      expect(m.ingredients.length).toBeGreaterThanOrEqual(3);
      expect(m.nutrition.calories).toBeGreaterThan(0);
      expect(m.cuisine.length).toBeGreaterThan(0);
      expect(m.tags.length).toBeGreaterThanOrEqual(1);
      for (const ing of m.ingredients) {
        expect(ing.quantity).toBeGreaterThan(0);
        expect(ing.unit.length).toBeGreaterThan(0);
      }
    }
  });
  it("supports week patterns under a 30-minute cap", () => {
    expect(
      byType("breakfast").filter((m) => totalMin(m) <= 30).length,
    ).toBeGreaterThanOrEqual(3);
    expect(
      byType("lunch").filter((m) => totalMin(m) <= 30).length,
    ).toBeGreaterThanOrEqual(4);
    expect(
      byType("dinner").filter((m) => totalMin(m) <= 30).length,
    ).toBeGreaterThanOrEqual(7);
  });
  it("vegetarian-tagged meals contain no meat or seafood", () => {
    const banned =
      /(chicken|beef|pork|turkey|bacon|sausage|lamb|salmon|shrimp|fish|tuna|cod)/i;
    for (const m of MEAL_BANK.filter((x) => x.tags.includes("vegetarian"))) {
      for (const ing of m.ingredients) {
        expect(ing.name).not.toMatch(banned);
      }
    }
  });
});
