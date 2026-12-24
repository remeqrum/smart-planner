import type { UsedFood } from "../../../data/foodLogRepository";
import type { Food } from "../../../data/foodsRepository";
import type { Recipe } from "../../../lib/nutrition";
import { matchesQuery, normalizeForSearch } from "../../../lib/search";

/** What can be put into the log. */
export type LogItem = { kind: "food"; id: string; name: string; food: Food } | { kind: "recipe"; id: string; name: string; recipe: Recipe } | { kind: "quick"; id: string; name: string; last: UsedFood };

/** The best matches first: names that start with the query, then words that do, then the rest. */
function rank(name: string, query: string): number {
  const text = normalizeForSearch(name);
  const start = normalizeForSearch(query);
  if (text.startsWith(start)) return 0;
  const first = start.split(/\s+/)[0];
  return text.split(/[\s(,-]+/).some((word) => word.startsWith(first)) ? 1 : text.includes(first) ? 2 : 3;
}

/** `uses` says how often something was eaten: familiar foods come before the others of the same rank. */
export function searchByName<T extends { id: string; name: string; aliases?: string }>(items: T[], query: string, uses: ReadonlyMap<string, number> = new Map()): T[] {
  return items
    .filter((item) => matchesQuery(query, item.name, item.aliases ?? ""))
    .map((item) => ({ item, rank: rank(item.name, query), uses: uses.get(item.id) ?? 0 }))
    .sort((a, b) => a.rank - b.rank || b.uses - a.uses || a.item.name.length - b.item.name.length)
    .map(({ item }) => item);
}

/** Foods and recipes for a query. */
export function searchLogItems(foods: Food[], recipes: Recipe[], query: string, uses?: ReadonlyMap<string, number>): LogItem[] {
  const items = [
    ...recipes.map((recipe) => ({ id: recipe.id, name: recipe.name, aliases: "", item: { kind: "recipe", id: recipe.id, name: recipe.name, recipe } satisfies LogItem as LogItem })),
    ...foods.filter((f) => !f.hidden && !f.deleted).map((food) => ({ id: food.id, name: food.name, aliases: food.aliases, item: { kind: "food", id: food.id, name: food.name, food } satisfies LogItem as LogItem })),
  ];
  return searchByName(items, query, uses).map(({ item }) => item);
}
