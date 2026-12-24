import { notifyChange } from "./changes";
import { getDb } from "./db";
import { newId, nowUtc } from "./records";

export type HabitSchedule =
  | { kind: "daily" }
  /** ISO weekdays, 1 = Monday. */
  | { kind: "weekdays"; weekdays: number[] }
  | { kind: "weekly"; times: number };

export interface Habit {
  id: string;
  name: string;
  color: string;
  schedule: HabitSchedule;
  /** Local date the habit counts from. */
  startDate: string;
}

export type HabitInput = Omit<Habit, "id">;

/** Done dates by habit id. */
export type HabitLogs = Map<string, Set<string>>;

interface Row {
  id: string;
  name: string;
  color: string;
  schedule: string;
  weekdays: string;
  times_per_week: number;
  start_date: string;
}

function scheduleFromRow(row: Row): HabitSchedule {
  if (row.schedule === "weekdays") return { kind: "weekdays", weekdays: JSON.parse(row.weekdays) as number[] };
  if (row.schedule === "weekly") return { kind: "weekly", times: Number(row.times_per_week) };
  return { kind: "daily" };
}

const scheduleValues = (s: HabitSchedule) => [s.kind, JSON.stringify(s.kind === "weekdays" ? s.weekdays : []), s.kind === "weekly" ? s.times : 1];

export const habitsRepository = {
  async list(): Promise<Habit[]> {
    const db = await getDb();
    const rows = await db.select<Row>(
      "SELECT id, name, color, schedule, weekdays, times_per_week, start_date FROM habits WHERE deleted_at IS NULL ORDER BY sort_order",
    );
    return rows.map((row) => ({ id: row.id, name: row.name, color: row.color, schedule: scheduleFromRow(row), startDate: row.start_date }));
  },

  async create(input: HabitInput): Promise<Habit> {
    const db = await getDb();
    const id = newId();
    const now = nowUtc();
    const [{ next }] = await db.select<{ next: number }>("SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM habits");
    await db.execute(
      `INSERT INTO habits (id, name, color, schedule, weekdays, times_per_week, start_date, sort_order, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [id, input.name.trim(), input.color, ...scheduleValues(input.schedule), input.startDate, next, now, now],
    );
    notifyChange("habits");
    return { ...input, id, name: input.name.trim() };
  },

  async update(id: string, input: HabitInput): Promise<void> {
    const db = await getDb();
    await db.execute(
      `UPDATE habits SET name = $1, color = $2, schedule = $3, weekdays = $4, times_per_week = $5, start_date = $6, updated_at = $7
       WHERE id = $8`,
      [input.name.trim(), input.color, ...scheduleValues(input.schedule), input.startDate, nowUtc(), id],
    );
    notifyChange("habits");
  },

  async remove(id: string): Promise<void> {
    const db = await getDb();
    const now = nowUtc();
    await db.execute("UPDATE habits SET deleted_at = $1, updated_at = $2 WHERE id = $3", [now, now, id]);
    notifyChange("habits");
  },

  async restore(id: string): Promise<void> {
    const db = await getDb();
    await db.execute("UPDATE habits SET deleted_at = NULL, updated_at = $1 WHERE id = $2", [nowUtc(), id]);
    notifyChange("habits");
  },

  async listLogs(): Promise<HabitLogs> {
    const db = await getDb();
    const rows = await db.select<{ habit_id: string; date: string }>("SELECT habit_id, date FROM habit_logs WHERE deleted_at IS NULL");
    const logs: HabitLogs = new Map();
    for (const row of rows) {
      const dates = logs.get(row.habit_id);
      if (dates) dates.add(row.date);
      else logs.set(row.habit_id, new Set([row.date]));
    }
    return logs;
  },

  /** There is one row per habit and day: it is hidden and revived as the user toggles the day. */
  async setDone(habitId: string, date: string, done: boolean): Promise<void> {
    const db = await getDb();
    const now = nowUtc();
    if (done) {
      await db.execute(
        `INSERT INTO habit_logs (id, habit_id, date, created_at, updated_at) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (habit_id, date) DO UPDATE SET deleted_at = NULL, updated_at = excluded.updated_at`,
        [newId(), habitId, date, now, now],
      );
    } else {
      await db.execute("UPDATE habit_logs SET deleted_at = $1, updated_at = $2 WHERE habit_id = $3 AND date = $4", [now, now, habitId, date]);
    }
    notifyChange("habits");
  },
};
