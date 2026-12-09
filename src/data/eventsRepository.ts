import { matchesQuery } from "../lib/search";
import { notifyChange } from "./changes";
import { getDb } from "./db";
import { newId, nowUtc } from "./records";

/**
 * A calendar event.
 * Timed: start and end are UTC instants, timeZone is where the event was planned.
 * All-day: start and end are dates (YYYY-MM-DD), end inclusive.
 */
export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  location: string;
  categoryId: string | null;
  allDay: boolean;
  start: string;
  end: string;
  timeZone: string;
}

export type EventInput = Omit<CalendarEvent, "id">;

/** Range to load: instants for timed events, dates (inclusive) for all-day events. */
export interface EventRange {
  startInstant: string;
  endInstant: string;
  startDate: string;
  endDate: string;
}

interface Row {
  id: string;
  title: string;
  description: string;
  location: string;
  category_id: string | null;
  all_day: number;
  start_at: string | null;
  end_at: string | null;
  start_date: string | null;
  end_date: string | null;
  time_zone: string;
}

const COLUMNS =
  "id, title, description, location, category_id, all_day, start_at, end_at, start_date, end_date, time_zone";

function fromRow(row: Row): CalendarEvent {
  const allDay = row.all_day === 1;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    location: row.location,
    categoryId: row.category_id,
    allDay,
    start: (allDay ? row.start_date : row.start_at) ?? "",
    end: (allDay ? row.end_date : row.end_at) ?? "",
    timeZone: row.time_zone,
  };
}

/** Column values for the time fields, in the order all_day, start_at, end_at, start_date, end_date. */
function timeColumns(e: EventInput): [number, string | null, string | null, string | null, string | null] {
  return e.allDay ? [1, null, null, e.start, e.end] : [0, e.start, e.end, null, null];
}

export const eventsRepository = {
  async listInRange(range: EventRange): Promise<CalendarEvent[]> {
    const db = await getDb();
    const rows = await db.select<Row>(
      `SELECT ${COLUMNS} FROM events
       WHERE deleted_at IS NULL AND (
         (all_day = 0 AND start_at < $1 AND end_at > $2) OR
         (all_day = 1 AND start_date <= $3 AND end_date >= $4)
       )
       ORDER BY all_day DESC, start_at, start_date`,
      [range.endInstant, range.startInstant, range.endDate, range.startDate],
    );
    return rows.map(fromRow);
  },

  async get(id: string): Promise<CalendarEvent | null> {
    const db = await getDb();
    const rows = await db.select<Row>(`SELECT ${COLUMNS} FROM events WHERE id = $1 AND deleted_at IS NULL`, [id]);
    return rows[0] ? fromRow(rows[0]) : null;
  },

  async create(input: EventInput): Promise<CalendarEvent> {
    const db = await getDb();
    const id = newId();
    const now = nowUtc();
    await db.execute(
      `INSERT INTO events (id, title, description, location, category_id,
         all_day, start_at, end_at, start_date, end_date, time_zone, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [id, input.title.trim(), input.description, input.location, input.categoryId, ...timeColumns(input), input.timeZone, now, now],
    );
    notifyChange("events");
    return { ...input, id, title: input.title.trim() };
  },

  async update(id: string, input: EventInput): Promise<void> {
    const db = await getDb();
    await db.execute(
      `UPDATE events SET title = $1, description = $2, location = $3, category_id = $4,
         all_day = $5, start_at = $6, end_at = $7, start_date = $8, end_date = $9, time_zone = $10,
         updated_at = $11
       WHERE id = $12`,
      [input.title.trim(), input.description, input.location, input.categoryId, ...timeColumns(input), input.timeZone, nowUtc(), id],
    );
    notifyChange("events");
  },

  async remove(id: string): Promise<void> {
    const db = await getDb();
    const now = nowUtc();
    await db.execute("UPDATE events SET deleted_at = $1, updated_at = $2 WHERE id = $3", [now, now, id]);
    notifyChange("events");
  },

  async restore(id: string): Promise<void> {
    const db = await getDb();
    await db.execute("UPDATE events SET deleted_at = NULL, updated_at = $1 WHERE id = $2", [nowUtc(), id]);
    notifyChange("events");
  },

  async search(query: string, limit = 20): Promise<CalendarEvent[]> {
    const db = await getDb();
    const rows = await db.select<Row>(
      `SELECT ${COLUMNS} FROM events WHERE deleted_at IS NULL ORDER BY COALESCE(start_at, start_date) DESC`,
    );
    return rows
      .filter((r) => matchesQuery(query, r.title, r.description, r.location))
      .slice(0, limit)
      .map(fromRow);
  },
};
