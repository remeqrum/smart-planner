import { notifyChange, type ChangeTopic } from "./changes";
import { getDb } from "./db";
import { newId, nowUtc } from "./records";

/** A named, colored item: event category, project or tag. */
export interface ColorItem {
  id: string;
  name: string;
  color: string;
}

export interface ColorItemInput {
  name: string;
  color: string;
}

interface Row {
  id: string;
  name: string;
  color: string;
}

export interface ColorListRepository {
  list(): Promise<ColorItem[]>;
  create(input: ColorItemInput): Promise<ColorItem>;
  update(id: string, input: ColorItemInput): Promise<void>;
  remove(id: string): Promise<void>;
  restore(id: string): Promise<void>;
}

/** Same CRUD for every table shaped (id, name, color, sort_order, timestamps). */
export function createColorListRepository(
  table: "event_categories" | "projects" | "tags" | "day_label_types",
  topic: ChangeTopic,
): ColorListRepository {
  return {
    async list() {
      const db = await getDb();
      return db.select<Row>(
        `SELECT id, name, color FROM ${table} WHERE deleted_at IS NULL ORDER BY sort_order, name`,
      );
    },

    async create({ name, color }) {
      const db = await getDb();
      const now = nowUtc();
      const id = newId();
      const [{ next }] = await db.select<{ next: number }>(
        `SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM ${table}`,
      );
      await db.execute(
        `INSERT INTO ${table} (id, name, color, sort_order, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [id, name.trim(), color, next, now, now],
      );
      notifyChange(topic);
      return { id, name: name.trim(), color };
    },

    async update(id, { name, color }) {
      const db = await getDb();
      await db.execute(`UPDATE ${table} SET name = $1, color = $2, updated_at = $3 WHERE id = $4`, [
        name.trim(),
        color,
        nowUtc(),
        id,
      ]);
      notifyChange(topic);
    },

    async remove(id) {
      const db = await getDb();
      const now = nowUtc();
      await db.execute(`UPDATE ${table} SET deleted_at = $1, updated_at = $2 WHERE id = $3`, [now, now, id]);
      notifyChange(topic);
    },

    async restore(id) {
      const db = await getDb();
      await db.execute(`UPDATE ${table} SET deleted_at = NULL, updated_at = $1 WHERE id = $2`, [nowUtc(), id]);
      notifyChange(topic);
    },
  };
}

export const eventCategoriesRepository = createColorListRepository("event_categories", "eventCategories");
export const projectsRepository = createColorListRepository("projects", "projects");
export const tagsRepository = createColorListRepository("tags", "tags");
