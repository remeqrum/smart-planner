import { describe, expect, it } from "vitest";
import { ageOn, basalRate, baseExpenditure, calculateTargets, calorieWarnings, energyOf, goalCalories, lacksMacros, NO_NUTRIENTS, nutrientsFor, recipeValues, sumNutrients, withCalories, type NutritionProfile } from "./nutrition";

const TODAY = "2026-12-24";
const man: NutritionProfile = { sex: "male", birthDate: "1996-05-10", height: 180, activity: "light", goal: "maintain", pace: 0 };
const woman: NutritionProfile = { sex: "female", birthDate: "1996-05-10", height: 165, activity: "sitting", goal: "lose", pace: 0.5 };

describe("nutrients", () => {
  const rice = { ...NO_NUTRIENTS, calories: 130, protein: 2.7, fat: 0.3, carbs: 28, salt: 0 };

  it("scales values and keeps unknown ones unknown", () => {
    expect(nutrientsFor(rice, 200)).toMatchObject({ calories: 260, protein: 5.4, carbs: 56, fiber: null, salt: 0 });
  });

  it("adds up what is known", () => {
    const sum = sumNutrients([rice, { ...NO_NUTRIENTS, calories: 700 }]);
    expect(sum).toMatchObject({ calories: 830, protein: 2.7, fiber: null });
    expect(sumNutrients([])).toMatchObject({ calories: 0, protein: 0, fiber: 0 });
  });

  it("notices entries without macros", () => {
    expect(lacksMacros({ ...NO_NUTRIENTS, calories: 700 })).toBe(true);
    expect(lacksMacros(rice)).toBe(false);
    expect(lacksMacros(NO_NUTRIENTS)).toBe(false);
  });

  it("computes the energy of the macros", () => {
    expect(energyOf({ ...NO_NUTRIENTS, protein: 10, fat: 10, carbs: 10, fiber: 5 })).toBe(180);
  });
});

describe("recipeValues", () => {
  const foods = new Map([
    ["a", { per100: { ...NO_NUTRIENTS, calories: 300, protein: 10, fat: 0, carbs: 60 } }],
    ["b", { per100: { ...NO_NUTRIENTS, calories: 100, protein: 20, fat: 2, carbs: 0 } }],
  ]);
  const ingredients = [
    { id: "1", foodId: "a", amount: 200 },
    { id: "2", foodId: "b", amount: 300 },
  ];

  it("uses the cooked weight", () => {
    const r = recipeValues({ servings: 4, cookedWeight: 1000, ingredients }, foods);
    expect(r.total.calories).toBe(900);
    expect(r.per100.calories).toBeCloseTo(90);
    expect(r.per100.protein).toBeCloseTo(8);
    expect(r.perServing.calories).toBe(225);
    expect(r.servingWeight).toBe(250);
  });

  it("falls back to the weight of the ingredients", () => {
    const r = recipeValues({ servings: 2, cookedWeight: null, ingredients }, foods);
    expect(r.weight).toBe(500);
    expect(r.per100.calories).toBeCloseTo(180);
  });

  it("survives an empty recipe", () => {
    expect(recipeValues({ servings: 1, cookedWeight: null, ingredients: [] }, foods).per100.calories).toBe(0);
  });
});

describe("targets", () => {
  it("counts full years", () => {
    expect(ageOn("1996-05-10", "2026-05-09")).toBe(29);
    expect(ageOn("1996-05-10", "2026-05-10")).toBe(30);
  });

  it("follows Mifflin-St Jeor", () => {
    expect(basalRate(man, 80, TODAY)).toBe(800 + 1125 - 150 + 5);
    expect(basalRate(woman, 60, TODAY)).toBe(600 + 1031.25 - 150 - 161);
  });

  it("maintains the weight at the expenditure", () => {
    const { values, expenditure, limit } = calculateTargets(man, 80, TODAY);
    expect(expenditure).toBeCloseTo(1780 * 1.35);
    expect(values).toMatchObject({ calories: 2400, protein: 112, fat: 80, salt: 5, water: 2650 });
    expect(values.protein! * 4 + values.fat! * 9 + values.carbs! * 4).toBeCloseTo(2400, -1);
    expect(limit).toBeNull();
  });

  it("adds a surplus and takes a deficit by the pace", () => {
    const expenditure = baseExpenditure(man, 80, TODAY);
    expect(goalCalories({ ...man, goal: "gain", pace: 0.25 }, 80, expenditure, TODAY).calories).toBe(2680);
    expect(goalCalories({ ...man, goal: "lose", pace: 0.5 }, 80, expenditure, TODAY)).toEqual({ calories: 1850, limit: null });
  });

  it("never goes below the basal rate", () => {
    const r = calculateTargets(woman, 65, TODAY);
    expect(r.limit).toBe("bmr");
    expect(r.values.calories).toBeGreaterThanOrEqual(r.bmr);
    expect(r.values.calories - r.bmr).toBeLessThan(10);
  });

  it("never takes more than a quarter of the expenditure", () => {
    const active: NutritionProfile = { ...man, activity: "physical", goal: "lose", pace: 1 };
    const { values, limit, expenditure } = calculateTargets(active, 80, TODAY);
    expect(limit).toBe("deficit");
    expect(values.calories).toBeGreaterThanOrEqual(expenditure * 0.75);
    expect(calorieWarnings(values.calories, 0, expenditure)).toEqual([]);
  });

  it("does not suggest a deficit to minors and underweight people", () => {
    expect(calculateTargets({ ...woman, birthDate: "2010-01-01" }, 65, TODAY).limit).toBe("minor");
    const thin = calculateTargets(woman, 48, TODAY);
    expect(thin.limit).toBe("underweight");
    expect(thin.values.calories).toBeGreaterThanOrEqual(thin.expenditure - 5);
  });

  it("does not let a low measured expenditure push any goal below the basal rate", () => {
    expect(goalCalories(man, 80, 1200, TODAY)).toEqual({ calories: 1780, limit: "bmr" });
  });

  it("warns about targets that are too low", () => {
    expect(calorieWarnings(1500, 1780, 2400)).toEqual(["bmr", "deficit"]);
    expect(calorieWarnings(1790, 1780, 2400)).toEqual(["deficit"]);
    expect(calorieWarnings(2000, 1780, 2400)).toEqual([]);
  });

  it("does not count protein for extra weight", () => {
    expect(calculateTargets({ ...man, goal: "lose", pace: 0.5 }, 150, TODAY).values.protein).toBe(Math.round(27 * 1.8 ** 2 * 1.8));
  });

  it("moves a target to other calories", () => {
    const { values } = calculateTargets(man, 80, TODAY);
    const next = withCalories(values, 2000);
    expect(next).toMatchObject({ calories: 2000, protein: 112, fat: 67, salt: 5, water: 2650 });
    expect(next.protein! * 4 + next.fat! * 9 + next.carbs! * 4).toBeCloseTo(2000, -1);
    expect(withCalories({ ...values, protein: null }, 1200)).toMatchObject({ protein: null, carbs: Math.round(values.carbs! / 2) });
  });
});
