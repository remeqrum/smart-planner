import { isKnownRule } from "../lib/recurrence";
import { getDb, type DbStatement } from "./db";
import { nowUtc } from "./records";

/** A full copy of the data as JSON, and putting it back. */

/** Number of the last migration in src-tauri/migrations. */
export const SCHEMA_VERSION = 6;

/** Every table, the ones that others refer to first. */
export const TABLES = [
  "settings",
  "event_categories",
  "projects",
  "tags",
  "day_label_types",
  "task_statuses",
  "habits",
  "events",
  "tasks",
  "event_exceptions",
  "task_tags",
  "checklist_items",
  "day_labels",
  "time_blocks",
  "attachments",
  "habit_logs",
  "exercises",
  "programs",
  "workout_templates",
  "template_exercises",
  "program_days",
  "planned_workouts",
  "workout_sessions",
  "session_exercises",
  "set_entries",
  "measurement_types",
  "body_measurements",
  "progress_photos",
  "foods",
  "food_portions",
  "recipes",
  "recipe_ingredients",
  "food_entries",
  "water_entries",
  "activity_types",
  "activity_entries",
  "nutrition_profile",
  "nutrition_targets",
] as const;

type Table = (typeof TABLES)[number];

/** Tables that are never empty: a copy without them leaves their rows as they are. */
const SEEDED: readonly Table[] = ["task_statuses"];
/** Tables with a file of their own for every row. */
const WITH_FILES = ["attachments", "progress_photos"] as const;
type Value = string | number | null;
type Row = Record<string, Value>;

export interface Backup {
  app: "smart-planner";
  format: 1;
  schema: number;
  exportedAt: string;
  tables: Partial<Record<Table, Row[]>>;
  /** Attached files and progress photos in base64 by their id. */
  files: Record<string, string>;
}

export interface AttachedFile {
  id: string;
  name: string;
  size: number;
}

/** Attachments and photos that are still in use. */
export async function listAttachedFiles(): Promise<AttachedFile[]> {
  const db = await getDb();
  return db.select<AttachedFile>(
    "SELECT a.id, a.name, a.size FROM attachments a JOIN tasks t ON t.id = a.task_id AND t.deleted_at IS NULL WHERE a.deleted_at IS NULL UNION ALL SELECT id, name, size FROM progress_photos WHERE deleted_at IS NULL",
  );
}

/** `readFile` gives a stored file in base64, or null when it is not on the disk any more. */
export async function createBackup(readFile: ((id: string, name: string) => Promise<string | null>) | null): Promise<{ backup: Backup; missing: string[] }> {
  const db = await getDb();
  const tables: Backup["tables"] = {};
  for (const table of TABLES) tables[table] = await db.select<Row>(`SELECT * FROM ${table}`);
  const files: Backup["files"] = {};
  const missing: string[] = [];
  for (const { id, name } of readFile ? await listAttachedFiles() : []) {
    const content = await readFile!(id, name);
    if (content === null) missing.push(name);
    else files[id] = content;
  }
  return { backup: { app: "smart-planner", format: 1, schema: SCHEMA_VERSION, exportedAt: nowUtc(), tables, files }, missing };
}

export type BackupProblem = "notBackup" | "damaged" | "newer";

export class BackupError extends Error {
  readonly problem: BackupProblem;
  constructor(problem: BackupProblem) {
    super(problem);
    this.problem = problem;
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isRow = (value: unknown): value is Row =>
  isObject(value) &&
  typeof value.id === "string" &&
  (typeof value.rrule !== "string" || isKnownRule(value.rrule)) &&
  Object.values(value).every((v) => v === null || typeof v === "string" || (typeof v === "number" && Number.isFinite(v)));

/** Checks the text of a file before anything is changed. Throws a BackupError. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError("notBackup");
  }
  if (!isObject(data) || data.app !== "smart-planner") throw new BackupError("notBackup");
  if (typeof data.format !== "number" || typeof data.schema !== "number") throw new BackupError("damaged");
  if (data.format > 1 || data.schema > SCHEMA_VERSION) throw new BackupError("newer");
  const { tables, files = {} } = data;
  if (!isObject(tables) || !isObject(files) || !Object.values(files).every((f) => typeof f === "string")) throw new BackupError("damaged");
  for (const table of TABLES) {
    const rows = tables[table];
    // A copy made by an older version may not have the newest tables.
    if (rows === undefined && data.schema < SCHEMA_VERSION) continue;
    if (!Array.isArray(rows) || !rows.every(isRow)) throw new BackupError("damaged");
  }
  return { ...(data as unknown as Backup), files: files as Record<string, string> };
}

/**
 * Replaces all data with the copy, in one transaction. Rows are really deleted here: the copy has its own
 * deleted ones. Tables an older copy does not know become empty.
 */
export async function restoreBackup(backup: Backup, storeFile: (id: string, name: string, content: string) => Promise<void>): Promise<void> {
  const db = await getDb();
  const tables = TABLES.filter((table) => backup.tables[table]);
  const statements: DbStatement[] = [{ sql: "PRAGMA defer_foreign_keys = ON" }, ...TABLES.filter((table) => backup.tables[table] || !SEEDED.includes(table)).reverse().map((table) => ({ sql: `DELETE FROM ${table}` }))];
  for (const table of tables) {
    const columns = (await db.select<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`)).map((c) => c.name);
    for (const row of backup.tables[table]!) {
      // Columns that are missing in an older copy get their default values.
      const names = columns.filter((name) => row[name] !== undefined);
      statements.push({ sql: `INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map((_, i) => `$${i + 1}`).join(", ")})`, params: names.map((name) => row[name]) });
    }
  }
  // Files first: they do not touch the current data, and a failure here leaves everything as it was.
  for (const { id, name } of WITH_FILES.flatMap((table) => backup.tables[table] ?? [])) {
    const content = backup.files[id as string];
    if (content !== undefined) await storeFile(String(id), String(name), content);
  }
  await db.transaction(statements);
}
