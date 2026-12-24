import { describe, expect, it } from "vitest";
import type { FoodEntry } from "../../../data/foodLogRepository";
import type { Food } from "../../../data/foodsRepository";
import { NO_NUTRIENTS, type Recipe } from "../../../lib/nutrition";
import { searchLogItems } from "./foodSearch";
import { amountOf, quantityOf, sourceOfEntry, sourceOfFood, sourceOfRecipe } from "./logSource";

const food = (id: string, name: string, patch: Partial<Food> = {}): Food => ({ id, name, group: "fruit", unit: "g", per100: { ...NO_NUTRIENTS, calories: 50 }, portions: [], builtin: true, changed: false, approximate: false, hidden: false, deleted: false, aliases: "", ...patch });
const apple = food("apple", "Apple", { portions: [{ id: "p", key: "piece", name: "", amount: 180 }, { id: "q", key: null, name: "Small", amount: 120 }] });
const entry = (patch: Partial<FoodEntry> = {}): FoodEntry => ({ ...NO_NUTRIENTS, id: "e", date: "2026-12-24", time: "09:00", kind: "food", sourceId: "apple", name: "Apple", amount: 360, unit: "g", portionName: "piece", portionAmount: 180, calories: 180, ...patch });
const recipe: Recipe = { id: "r", name: "Apple salad", note: "", servings: 2, cookedWeight: null, ingredients: [{ id: "i", foodId: "apple", amount: 500 }] };

describe("log source", () => {
  it("offers the first portion, or 100 g when there is none", () => {
    expect(quantityOf(undefined, sourceOfFood(apple))).toEqual({ portion: 0, count: 1 });
    expect(quantityOf(undefined, sourceOfFood(food("x", "X")))).toEqual({ portion: -1, count: 100 });
  });

  it("repeats the last quantity", () => {
    const source = sourceOfFood(apple);
    expect(quantityOf(entry(), source)).toEqual({ portion: 0, count: 2 });
    expect(quantityOf(entry({ portionName: "", portionAmount: null, amount: 75 }), source)).toEqual({ portion: -1, count: 75 });
    expect(quantityOf(entry({ portionName: "Gone", portionAmount: 90 }), source)).toEqual({ portion: -1, count: 360 });
  });

  it("counts servings of a recipe by its current weight", () => {
    const source = sourceOfRecipe(recipe, new Map([["apple", apple]]));
    expect(source).toMatchObject({ per100: { calories: 50 }, portions: [{ name: "serving", amount: 250 }] });
    const quantity = quantityOf(entry({ kind: "recipe", portionName: "serving", portionAmount: 300, amount: 600 }), source);
    expect(quantity).toEqual({ portion: 0, count: 2 });
    expect(amountOf(quantity, source)).toBe(500);
  });

  it("edits an entry with the values it was logged with", () => {
    // The food has 50 kcal now, the entry was logged with 60.
    const source = sourceOfEntry(entry({ calories: 216, portionAmount: 200, amount: 400 }), sourceOfFood(apple));
    expect(source.per100.calories).toBeCloseTo(54);
    expect(source.portions.map((p) => p.amount)).toEqual([200, 180, 120]);
    expect(quantityOf(entry({ portionAmount: 200, amount: 400 }), source)).toEqual({ portion: 0, count: 2 });
    expect(sourceOfEntry(entry({ sourceId: null }), null).portions).toEqual([{ name: "piece", amount: 180 }]);
  });
});

describe("search", () => {
  const foods = [
    food("juice", "Juice, apple", { aliases: "Сок яблочный Jablkový džús" }),
    apple,
    food("pine", "Pineapple"),
    food("hidden", "Apple dried", { hidden: true }),
    food("cheese", "Goat cheese", { aliases: "Козий сыр Mäkký kozí syr" }),
  ];
  const names = (query: string, uses?: Map<string, number>) => searchLogItems(foods, [recipe], query, uses).map((i) => i.name);

  it("puts the names that start with the query first", () => {
    expect(names("apple")).toEqual(["Apple", "Apple salad", "Juice, apple", "Pineapple"]);
  });

  it("prefers what is eaten often", () => {
    expect(names("apple", new Map([["r", 5]]))[0]).toBe("Apple salad");
  });

  it("finds a food in any language and without accents", () => {
    expect(names("сок ябл")).toEqual(["Juice, apple"]);
    expect(names("makky")).toEqual(["Goat cheese"]);
    expect(names("MÄKKÝ syr")).toEqual(["Goat cheese"]);
  });
});
