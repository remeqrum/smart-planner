import { describe, expect, it } from "vitest";
import { energyOf, FOOD_GROUPS } from "../lib/nutrition";
import { libraryFoodId, loadFoodLibrary } from "./foodLibrary";

const library = await loadFoodLibrary();

describe("food library", () => {
  it("has 500 to 800 foods in every group", () => {
    expect(library.length).toBeGreaterThanOrEqual(500);
    expect(library.length).toBeLessThanOrEqual(800);
    const used = new Set(library.map((f) => f.group));
    expect(FOOD_GROUPS.filter((g) => !used.has(g))).toEqual(["other"]);
  });

  it("has unique ids and unique names in every language", () => {
    expect(new Set(library.map((f) => f.id)).size).toBe(library.length);
    for (const language of ["ru", "en", "sk"] as const) {
      const names = library.map((f) => f.name[language]);
      expect(names.filter((n, i) => !n || names.indexOf(n) !== i)).toEqual([]);
    }
  });

  it("keeps the ids of the foods", () => {
    const name = (n: number) => library.find((f) => f.id === libraryFoodId(n))?.name.en;
    expect([name(1), name(250), name(500), name(702)]).toEqual(["Apple", "Chicken breast, raw", "Olive oil", "Kapustnica (sauerkraut soup)"]);
  });

  it("has sensible values", () => {
    const wrong = library.filter(({ per100: v }) => {
      const parts = (v.protein ?? 0) + (v.fat ?? 0) + (v.carbs ?? 0) + (v.fiber ?? 0);
      return v.calories < 0 || v.calories > 905 || parts > 108 || (v.sugar ?? 0) > (v.carbs ?? 0) || v.protein === null || v.fat === null || v.carbs === null;
    });
    expect(wrong.map((f) => f.name.en)).toEqual([]);
    // Alcohol has calories without macros; spices and bran are mostly fiber.
    const off = library.filter((f) => f.group !== "drinks" && Math.abs(energyOf(f.per100) - f.per100.calories) > Math.max(30, f.per100.calories * 0.2) && (f.per100.fiber ?? 0) < 15);
    expect(off.map((f) => f.name.en)).toEqual(["Vanilla extract"]);
  });

  it("has portions with a weight", () => {
    expect(library.filter((f) => f.portions.length === 0).map((f) => f.name.en)).toEqual([]);
    expect(library.flatMap((f) => f.portions).every((p) => p.amount > 0)).toBe(true);
    expect(library.filter((f) => new Set(f.portions.map((p) => p.key)).size !== f.portions.length)).toEqual([]);
  });
});
