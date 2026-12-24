import type { FoodEntry, UsedFood } from "../../../data/foodLogRepository";
import type { Food } from "../../../data/foodsRepository";
import { recipeValues, scaleNutrients, type FoodUnit, type Nutrients, type Recipe } from "../../../lib/nutrition";

export interface SourcePortion {
  /** As it is stored in the log: a key of the library or the name the user gave. */
  name: string;
  amount: number;
}

/** A food or a recipe in the form the amount is entered in. */
export interface LogSource {
  kind: "food" | "recipe";
  id: string;
  name: string;
  unit: FoodUnit;
  per100: Nutrients;
  portions: SourcePortion[];
}

export const sourceOfFood = (food: Food): LogSource => ({
  kind: "food",
  id: food.id,
  name: food.name,
  unit: food.unit,
  per100: food.per100,
  portions: food.portions.map((p) => ({ name: p.key ?? p.name, amount: p.amount })),
});

export function sourceOfRecipe(recipe: Recipe, foods: Map<string, Food>): LogSource {
  const { per100, servingWeight } = recipeValues(recipe, foods);
  return { kind: "recipe", id: recipe.id, name: recipe.name, unit: "g", per100, portions: servingWeight > 0 ? [{ name: "serving", amount: servingWeight }] : [] };
}

const sameAmount = (a: number, b: number) => Math.abs(a - b) < 0.01;
const portionIndex = (portions: SourcePortion[], name: string, amount: number) => portions.findIndex((p) => p.name === name && sameAmount(p.amount, amount));

/** An entry keeps its own values: the food may have changed since. `current` only adds its portions. */
export function sourceOfEntry(entry: FoodEntry, current: LogSource | null): LogSource {
  const portions = [...(current?.portions ?? [])];
  if (entry.portionAmount && portionIndex(portions, entry.portionName, entry.portionAmount) < 0) portions.unshift({ name: entry.portionName, amount: entry.portionAmount });
  return {
    kind: entry.kind === "recipe" ? "recipe" : "food",
    id: entry.sourceId ?? "",
    name: entry.name,
    unit: entry.unit,
    per100: scaleNutrients(entry, entry.amount ? 100 / entry.amount : 0),
    portions,
  };
}

export interface Quantity {
  /** Index of the portion, -1 for g or ml. */
  portion: number;
  count: number | null;
}

/** The quantity of an entry, or of the last time something was eaten. */
export function quantityOf(entry: FoodEntry | UsedFood | undefined, source: LogSource): Quantity {
  if (!entry?.amount) return source.portions.length > 0 ? { portion: 0, count: 1 } : { portion: -1, count: 100 };
  const tidy = (n: number) => Math.round(n * 100) / 100;
  if (entry.portionAmount) {
    // The weight of a serving changes with the recipe, "two servings" stay two servings.
    const exact = portionIndex(source.portions, entry.portionName, entry.portionAmount);
    const portion = exact >= 0 ? exact : source.portions.findIndex((p) => p.name === entry.portionName);
    if (portion >= 0) return { portion, count: tidy(entry.amount / entry.portionAmount) };
  }
  return { portion: -1, count: tidy(entry.amount) };
}

export const amountOf = ({ portion, count }: Quantity, source: LogSource) => (count ?? 0) * (portion < 0 ? 1 : source.portions[portion].amount);
