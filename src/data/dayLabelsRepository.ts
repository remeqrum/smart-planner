import { notifyChange } from "./changes";
import { createColorListRepository } from "./colorListRepository";
import { getDb } from "./db";
import { newId, nowUtc } from "./records";

/** A colored label on a day or a range of days. Dates are YYYY-MM-DD, end inclusive. */
export interface DayLabel {
  id: string;
  typeId: string;
  name: string;
  color: string;
  startDate: string;
  endDate: string;
}

export type DayLabelInput = Pick<DayLabel, "typeId" | "startDate" | "endDate">;

interface Row {
  id: string;
  type_id: string;
  name: string;
  color: string;
  start_date: string;
  end_date: string;
}

export const dayLabelTypesRepository = createColorListRepository("day_label_types", "dayLabels");

export const dayLabelsRepository = {
  /** Labels touching the dates from `startDate` to `endDate` (inclusive). Labels of deleted types are hidden. */
  async listInRange(startDate: string, endDate: string): Promise<DayLabel[]> {
    const db = await getDb();
    const rows = await db.select<Row>(
      `SELECT l.id, l.type_id, t.name, t.color, l.start_date, l.end_date
       FROM day_labels l JOIN day_label_types t ON t.id = l.type_id AND t.deleted_at IS NULL
       WHERE l.deleted_at IS NULL AND l.start_date <= $1 AND l.end_date >= $2
       ORDER BY l.start_date, t.sort_order`,
      [endDate, startDate],
    );
    return rows.map((r) => ({ id: r.id, typeId: r.type_id, name: r.name, color: r.color, startDate: r.start_date, endDate: r.end_date }));
  },

  async create(input: DayLabelInput): Promise<string> {
    const db = await getDb();
    const id = newId();
    const now = nowUtc();
    await db.execute(
      "INSERT INTO day_labels (id, type_id, start_date, end_date, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6)",
      [id, input.typeId, input.startDate, input.endDate, now, now],
    );
    notifyChange("dayLabels");
    return id;
  },

  async update(id: string, input: DayLabelInput): Promise<void> {
    const db = await getDb();
    await db.execute("UPDATE day_labels SET type_id = $1, start_date = $2, end_date = $3, updated_at = $4 WHERE id = $5", [
      input.typeId,
      input.startDate,
      input.endDate,
      nowUtc(),
      id,
    ]);
    notifyChange("dayLabels");
  },

  async remove(id: string): Promise<void> {
    const db = await getDb();
    const now = nowUtc();
    await db.execute("UPDATE day_labels SET deleted_at = $1, updated_at = $2 WHERE id = $3", [now, now, id]);
    notifyChange("dayLabels");
  },

  async restore(id: string): Promise<void> {
    const db = await getDb();
    await db.execute("UPDATE day_labels SET deleted_at = NULL, updated_at = $1 WHERE id = $2", [nowUtc(), id]);
    notifyChange("dayLabels");
  },
};
