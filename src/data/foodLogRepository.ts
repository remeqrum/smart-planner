import type { FoodUnit, Nutrients } from "../lib/nutrition";
import { notifyChange, type ChangeTopic } from "./changes";
import { getDb, type DbStatement } from "./db";
import { newId } from "./records";
import { putRow, setDeleted } from "./statements";

export type FoodEntryKind = "food" | "recipe" | "quick";

/** What was eaten, with the name and the values it had at that moment. */
export interface FoodEntry extends Nutrients {
  id: string;
  date: string;
  time: string;
  kind: FoodEntryKind;
  /** Food or recipe, null for a quick entry. */
  sourceId: string | null;
  /** May be empty for a quick entry. */
  name: string;
  /** g or ml, null for a quick entry. */
  amount: number | null;
  unit: FoodUnit;
  /** The portion it was entered in; no amount when it was entered in g or ml. */
  portionName: string;
  portionAmount: number | null;
}

/** Something that was eaten lately, as it was logged the last time. */
export interface UsedFood extends FoodEntry {
  uses: number;
}

export interface WaterEntry {
  id: string;
  date: string;
  time: string;
  /** ml */
  amount: number;
}

export interface ActivityType {
  id: string;
  name: string;
  met: number;
}

export interface ActivityEntry {
  id: string;
  date: string;
  time: string;
  /** Key of a built-in activity or id of an ActivityType. */
  typeId: string;
  minutes: number | null;
  calories: number;
  note: string;
}

const ENTRY_COLUMNS =
  "id, date, time, kind, source_id AS sourceId, name, amount, unit, portion_name AS portionName, portion_amount AS portionAmount, calories, protein, fat, carbs, fiber, sugar, salt";

async function run(topic: ChangeTopic, ...statements: DbStatement[]): Promise<void> {
  const db = await getDb();
  await db.transaction(statements);
  notifyChange(topic);
}

const entryRow = (e: FoodEntry) => ({
  id: e.id,
  date: e.date,
  time: e.time,
  kind: e.kind,
  source_id: e.sourceId,
  name: e.name.trim(),
  amount: e.amount,
  unit: e.unit,
  portion_name: e.portionName,
  portion_amount: e.portionAmount,
  calories: e.calories,
  protein: e.protein,
  fat: e.fat,
  carbs: e.carbs,
  fiber: e.fiber,
  sugar: e.sugar,
  salt: e.salt,
});

export const foodLogRepository = {
  /** Entries of the days in between, both included, by time. */
  async listEntries(start: string, end: string): Promise<FoodEntry[]> {
    const db = await getDb();
    return db.select<FoodEntry>(`SELECT ${ENTRY_COLUMNS} FROM food_entries WHERE deleted_at IS NULL AND date >= $1 AND date <= $2 ORDER BY date, time, created_at`, [start, end]);
  },

  async saveEntry(entry: FoodEntry): Promise<void> {
    await run("foodLog", putRow("food_entries", entryRow(entry)));
  },

  /** Copies an entry to another day and returns the id of the copy. */
  async copyEntry(entry: FoodEntry, date: string, time: string): Promise<string> {
    const id = newId();
    await run("foodLog", putRow("food_entries", entryRow({ ...entry, id, date, time })));
    return id;
  },

  removeEntry: (id: string) => run("foodLog", setDeleted("food_entries", [id], true)),
  restoreEntry: (id: string) => run("foodLog", setDeleted("food_entries", [id], false)),

  /** What was eaten since a day, each thing once, the latest first. */
  async listUsed(since: string): Promise<UsedFood[]> {
    const db = await getDb();
    // SQLite takes the other columns from the row with the maximum.
    const rows = await db.select<UsedFood & { last: string }>(
      `SELECT ${ENTRY_COLUMNS}, COUNT(*) AS uses, MAX(date || time || created_at) AS last FROM food_entries
        WHERE deleted_at IS NULL AND date >= $1 AND name <> '' GROUP BY kind, COALESCE(source_id, name) ORDER BY last DESC`,
      [since],
    );
    return rows.map(({ last: _, ...row }) => row);
  },

  async listWater(start: string, end: string): Promise<WaterEntry[]> {
    const db = await getDb();
    return db.select<WaterEntry>("SELECT id, date, time, amount FROM water_entries WHERE deleted_at IS NULL AND date >= $1 AND date <= $2 ORDER BY date, time, created_at", [start, end]);
  },

  async saveWater(entry: WaterEntry): Promise<void> {
    await run("water", putRow("water_entries", { id: entry.id, date: entry.date, time: entry.time, amount: entry.amount }));
  },

  removeWater: (id: string) => run("water", setDeleted("water_entries", [id], true)),
  restoreWater: (id: string) => run("water", setDeleted("water_entries", [id], false)),

  /** Activities the user added, also the deleted ones: old entries need their names. */
  async listActivityTypes(): Promise<(ActivityType & { deleted: boolean })[]> {
    const db = await getDb();
    const rows = await db.select<ActivityType & { deletedAt: string | null }>("SELECT id, name, met, deleted_at AS deletedAt FROM activity_types ORDER BY name");
    return rows.map(({ deletedAt, ...type }) => ({ ...type, deleted: deletedAt !== null }));
  },

  async saveActivityType(type: ActivityType): Promise<void> {
    await run("activities", putRow("activity_types", { id: type.id, name: type.name.trim(), met: type.met }));
  },

  removeActivityType: (id: string) => run("activities", setDeleted("activity_types", [id], true)),
  restoreActivityType: (id: string) => run("activities", setDeleted("activity_types", [id], false)),

  async listActivities(start: string, end: string): Promise<ActivityEntry[]> {
    const db = await getDb();
    return db.select<ActivityEntry>(
      "SELECT id, date, time, type_id AS typeId, minutes, calories, note FROM activity_entries WHERE deleted_at IS NULL AND date >= $1 AND date <= $2 ORDER BY date, time, created_at",
      [start, end],
    );
  },

  async saveActivity(entry: ActivityEntry): Promise<void> {
    await run("activities", putRow("activity_entries", { id: entry.id, date: entry.date, time: entry.time, type_id: entry.typeId, minutes: entry.minutes, calories: entry.calories, note: entry.note.trim() }));
  },

  removeActivity: (id: string) => run("activities", setDeleted("activity_entries", [id], true)),
  restoreActivity: (id: string) => run("activities", setDeleted("activity_entries", [id], false)),
};
