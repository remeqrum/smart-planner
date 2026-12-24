import { FOOD_GROUPS, NUTRIENTS, type FoodGroup, type FoodUnit, type Nutrient, type Nutrients, type PortionKey } from "../lib/nutrition";
import { notifyChange } from "./changes";
import { getDb, type DbStatement } from "./db";
import { loadFoodLibrary, type LibraryFood } from "./foodLibrary";
import { groupBy, putRow, removeOthers, setDeleted } from "./statements";

export interface FoodPortion {
  id: string;
  /** Set for the portions of the library, their names are translated. */
  key: PortionKey | null;
  name: string;
  /** g or ml */
  amount: number;
}

export interface FoodInput {
  name: string;
  group: FoodGroup;
  unit: FoodUnit;
  /** For 100 g or 100 ml. */
  per100: Nutrients;
}

export interface Food extends FoodInput {
  id: string;
  portions: FoodPortion[];
  builtin: boolean;
  /** A built-in food the user has changed. */
  changed: boolean;
  /** Typical values instead of measured ones. */
  approximate: boolean;
  hidden: boolean;
  /** Custom foods are kept for the recipes they are used in. */
  deleted: boolean;
  /** Names in all languages and other words to search by. */
  aliases: string;
}

type Row = { id: string; name: string; food_group: FoodGroup; unit: FoodUnit; calories: number; hidden: number; deleted_at: string | null } & Record<Nutrient, number | null>;
interface PortionRow {
  id: string;
  food_id: string;
  name: string;
  amount: number;
}

const inputFromRow = (row: Row): FoodInput => ({
  name: row.name,
  group: FOOD_GROUPS.includes(row.food_group) ? row.food_group : "other",
  unit: row.unit === "ml" ? "ml" : "g",
  per100: { calories: row.calories, protein: row.protein, fat: row.fat, carbs: row.carbs, fiber: row.fiber, sugar: row.sugar, salt: row.salt },
});

function fromLibrary(f: LibraryFood, language: "ru" | "en", row: Row | undefined, own: FoodPortion[]): Food {
  const changed = row !== undefined && row.name !== "";
  // Only the numbers were corrected: the name is still the one of the library and follows the language.
  const renamed = changed && row.name !== f.name.ru && row.name !== f.name.en;
  const input = changed ? { ...inputFromRow(row), ...(renamed ? {} : { name: f.name[language] }) } : { name: f.name[language], group: f.group, unit: f.unit, per100: f.per100 };
  return {
    ...input,
    id: f.id,
    portions: [...f.portions.map((p) => ({ id: `${f.id}-${p.key}`, key: p.key, name: "", amount: p.amount })), ...own],
    builtin: true,
    changed,
    approximate: f.approximate && !changed,
    hidden: row?.hidden === 1,
    deleted: false,
    aliases: `${f.name.ru} ${f.name.en} ${f.name.sk} ${f.aliases}`,
  };
}

async function run(...statements: DbStatement[]): Promise<void> {
  const db = await getDb();
  await db.transaction(statements);
  notifyChange("foods");
}

const rowOf = (id: string, input: FoodInput, hidden: boolean) => {
  const { calories, ...rest } = input.per100;
  const values = Object.fromEntries(NUTRIENTS.map((n) => [n, rest[n]]));
  return { id, name: input.name.trim(), food_group: input.group, unit: input.unit, calories, ...values, hidden: hidden ? 1 : 0 };
};

export const foodsRepository = {
  /** Built-in and custom foods by name, also the hidden and deleted ones: recipes may need them. */
  async list(language: "ru" | "en"): Promise<Food[]> {
    const db = await getDb();
    const [library, rows, portionRows] = await Promise.all([
      loadFoodLibrary(),
      db.select<Row>(`SELECT id, name, food_group, unit, calories, ${NUTRIENTS.join(", ")}, hidden, deleted_at FROM foods`),
      db.select<PortionRow>("SELECT id, food_id, name, amount FROM food_portions WHERE deleted_at IS NULL ORDER BY sort_order, created_at"),
    ]);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const portions = groupBy(portionRows, "food_id");
    const own = (id: string): FoodPortion[] => (portions.get(id) ?? []).map((p) => ({ id: p.id, key: null, name: p.name, amount: p.amount }));
    const builtin = library.map((f) => fromLibrary(f, language, byId.get(f.id), own(f.id)));
    const known = new Set(library.map((f) => f.id));
    const custom = rows
      .filter((r) => !known.has(r.id))
      .map((r): Food => ({ ...inputFromRow(r), id: r.id, portions: own(r.id), builtin: false, changed: false, approximate: false, hidden: false, deleted: r.deleted_at !== null, aliases: "" }));
    return [...builtin, ...custom].sort((a, b) => a.name.localeCompare(b.name, language));
  },

  /**
   * Stores a food with the portions the user added, `portions` without a key. `input` is null when a built-in
   * food only got other portions: it stays as it is in the library, in both languages.
   */
  async save(id: string, input: FoodInput | null, portions: FoodPortion[], hidden = false): Promise<void> {
    const own = portions.filter((p) => p.key === null);
    await run(
      ...(input ? [putRow("foods", rowOf(id, input, hidden))] : []),
      ...own.map((p, i) => putRow("food_portions", { id: p.id, food_id: id, name: p.name.trim(), amount: p.amount, sort_order: i })),
      removeOthers("food_portions", "food_id", id, own.map((p) => p.id)),
    );
  },

  /** Takes a built-in food out of the lists, or back. */
  async setHidden(food: Food, hidden: boolean): Promise<void> {
    await run(putRow("foods", food.changed ? rowOf(food.id, food, hidden) : { id: food.id, name: "", hidden: hidden ? 1 : 0 }));
  },

  /** Brings the original name and values of a built-in food back. */
  async reset(food: Food): Promise<void> {
    await run(putRow("foods", { id: food.id, name: "", hidden: food.hidden ? 1 : 0 }));
  },

  remove: (id: string) => run(setDeleted("foods", [id], true)),
  restore: (id: string) => run(setDeleted("foods", [id], false)),
};
