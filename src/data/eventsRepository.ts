import { continueRuleFrom, endRuleOn, occurrenceOnOrAfter, shiftRule } from "../lib/recurrence";
import { matchesQuery } from "../lib/search";
import { addDays, daysBetween, todayDate } from "../lib/time";
import { notifyChange } from "./changes";
import { getDb, type DbStatement } from "./db";
import {
  expandSeries,
  nearestOccurrence,
  occurrenceAt,
  onDate,
  startDateOf,
  type CalendarEvent,
  type EventException,
  type EventInput,
  type EventOccurrence,
  type EventRange,
  type EventSeries,
} from "./eventSeries";
import { newId, nowUtc } from "./records";

export type { CalendarEvent, EventInput, EventOccurrence, EventRange } from "./eventSeries";

/** What an edit of a recurring event applies to. */
export type EditScope = "this" | "following" | "all";

/** An edit of an occurrence. Without `rrule` the series keeps its rule (moved along with the dates). */
export type EventEdit = Omit<EventInput, "rrule"> & { rrule?: string | null };

interface TimeRow {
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
  reminders: string;
}

interface Row extends TimeRow {
  id: string;
  rrule: string | null;
}

interface ExceptionRow extends TimeRow {
  id: string;
  event_id: string;
  occurrence_date: string;
  cancelled: number;
}

const FIELDS = "title, description, location, category_id, all_day, start_at, end_at, start_date, end_date, time_zone, reminders";
const COLUMNS = `id, ${FIELDS}, rrule`;

function parseReminders(json: string): number[] {
  try {
    const value: unknown = JSON.parse(json);
    return Array.isArray(value) ? value.filter((m): m is number => typeof m === "number" && m >= 0) : [];
  } catch {
    return [];
  }
}

function fieldsFromRow(row: TimeRow): Omit<EventInput, "rrule"> {
  const allDay = row.all_day === 1;
  return {
    title: row.title,
    description: row.description,
    location: row.location,
    categoryId: row.category_id,
    allDay,
    start: (allDay ? row.start_date : row.start_at) ?? "",
    end: (allDay ? row.end_date : row.end_at) ?? "",
    timeZone: row.time_zone,
    reminders: parseReminders(row.reminders),
  };
}

const fromRow = (row: Row): CalendarEvent => ({ id: row.id, ...fieldsFromRow(row), rrule: row.rrule });

/** Column values in the order of FIELDS. */
function fieldValues(e: Omit<EventInput, "rrule">): unknown[] {
  const time = e.allDay ? [1, null, null, e.start, e.end] : [0, e.start, e.end, null, null];
  return [e.title.trim(), e.description, e.location, e.categoryId, ...time, e.timeZone, JSON.stringify(e.reminders)];
}

/** A recurring event must start on a date its rule gives: move it to the first one if needed. */
function alignToRule(input: EventInput): EventInput {
  if (!input.rrule) return input;
  const start = startDateOf(input);
  return onDate(input, occurrenceOnOrAfter(input.rrule, start, start) ?? start);
}

async function loadSeries(where = "", params: unknown[] = []): Promise<EventSeries[]> {
  const db = await getDb();
  const rows = await db.select<Row>(`SELECT ${COLUMNS} FROM events WHERE deleted_at IS NULL ${where}`, params);
  if (!rows.some((r) => r.rrule)) return rows.map((r) => ({ event: fromRow(r), exceptions: [] }));
  const byEvent = new Map<string, EventException[]>();
  const single = rows.length === 1;
  const exceptions = await db.select<ExceptionRow>(
    `SELECT id, event_id, occurrence_date, cancelled, ${FIELDS} FROM event_exceptions WHERE deleted_at IS NULL ${single ? "AND event_id = $1" : ""}`,
    single ? [rows[0].id] : [],
  );
  for (const x of exceptions) {
    const list = byEvent.get(x.event_id) ?? [];
    list.push({ occurrenceDate: x.occurrence_date, changed: x.cancelled === 1 ? null : fieldsFromRow(x) });
    byEvent.set(x.event_id, list);
  }
  return rows.map((r) => ({ event: fromRow(r), exceptions: byEvent.get(r.id) ?? [] }));
}

async function getSeries(id: string): Promise<EventSeries | null> {
  return (await loadSeries("AND id = $1", [id]))[0] ?? null;
}

/** For repositories that create an event together with something of their own. */
export function insertEventStatement(id: string, input: EventInput): DbStatement {
  const now = nowUtc();
  return {
    sql: `INSERT INTO events (id, ${FIELDS}, rrule, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
    params: [id, ...fieldValues(input), input.rrule, now, now],
  };
}

async function insertEvent(input: EventInput): Promise<string> {
  const db = await getDb();
  const id = newId();
  const { sql, params } = insertEventStatement(id, input);
  await db.execute(sql, params);
  return id;
}

async function writeEvent(id: string, input: EventInput): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE events SET title = $1, description = $2, location = $3, category_id = $4,
       all_day = $5, start_at = $6, end_at = $7, start_date = $8, end_date = $9, time_zone = $10,
       reminders = $11, rrule = $12, updated_at = $13
     WHERE id = $14`,
    [...fieldValues(input), input.rrule, nowUtc(), id],
  );
}

async function setRule(id: string, rrule: string | null): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE events SET rrule = $1, updated_at = $2 WHERE id = $3", [rrule, nowUtc(), id]);
}

async function removeException(eventId: string, occurrenceDate: string): Promise<void> {
  const db = await getDb();
  const now = nowUtc();
  await db.execute(
    "UPDATE event_exceptions SET deleted_at = $1, updated_at = $2 WHERE event_id = $3 AND occurrence_date = $4 AND deleted_at IS NULL",
    [now, now, eventId, occurrenceDate],
  );
}

/** Stores a changed occurrence, or a cancelled one when `changed` is null. Replaces an earlier exception. */
async function putException(eventId: string, occurrenceDate: string, changed: Omit<EventInput, "rrule"> | null, timeZone: string): Promise<void> {
  await removeException(eventId, occurrenceDate);
  const db = await getDb();
  const now = nowUtc();
  const empty: Omit<EventInput, "rrule"> = {
    title: "",
    description: "",
    location: "",
    categoryId: null,
    allDay: true,
    start: occurrenceDate,
    end: occurrenceDate,
    timeZone,
    reminders: [],
  };
  await db.execute(
    `INSERT INTO event_exceptions (id, event_id, occurrence_date, cancelled, ${FIELDS}, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
    [newId(), eventId, occurrenceDate, changed ? 0 : 1, ...fieldValues(changed ?? empty), now, now],
  );
}

/**
 * After a series was edited: moves exceptions along with it (possibly to a new event), or drops them
 * when the rule itself changed and their dates mean nothing any more.
 */
async function carryExceptions(series: EventSeries, toEventId: string, shiftDays: number, keep: boolean, from = ""): Promise<void> {
  const affected = series.exceptions.filter((x) => x.occurrenceDate >= from);
  for (const x of affected) await removeException(series.event.id, x.occurrenceDate);
  if (!keep) return;
  for (const x of affected) await putException(toEventId, addDays(x.occurrenceDate, shiftDays), x.changed, series.event.timeZone);
}

export const eventsRepository = {
  /** Events in the range, recurring ones as separate occurrences. All-day first, then by start. */
  async listInRange(range: EventRange): Promise<EventOccurrence[]> {
    const db = await getDb();
    const rows = await db.select<Row>(
      `SELECT ${COLUMNS} FROM events
       WHERE deleted_at IS NULL AND rrule IS NULL AND (
         (all_day = 0 AND start_at < $1 AND end_at > $2) OR
         (all_day = 1 AND start_date <= $3 AND end_date >= $4)
       )`,
      [range.endInstant, range.startInstant, range.endDate, range.startDate],
    );
    const single = rows.map((r): EventOccurrence => ({ ...fromRow(r), occurrenceDate: null }));
    const repeated = (await loadSeries("AND rrule IS NOT NULL")).flatMap((s) => expandSeries(s, range));
    return [...single, ...repeated].sort(
      (a, b) => Number(b.allDay) - Number(a.allDay) || (a.start < b.start ? -1 : a.start > b.start ? 1 : 0),
    );
  },

  /** An event or one occurrence of it. Null when it does not exist or the occurrence was cancelled. */
  async get(id: string, occurrenceDate: string | null = null): Promise<EventOccurrence | null> {
    const series = await getSeries(id);
    if (!series) return null;
    if (series.event.rrule && occurrenceDate) return occurrenceAt(series, occurrenceDate);
    return { ...series.event, occurrenceDate: null };
  },

  async create(input: EventInput): Promise<CalendarEvent> {
    const aligned = alignToRule(input);
    const id = await insertEvent(aligned);
    notifyChange("events");
    return { ...aligned, id, title: aligned.title.trim() };
  },

  /** Replaces an event as a whole. To edit a recurring event use updateOccurrence. */
  async update(id: string, input: EventInput): Promise<void> {
    await writeEvent(id, alignToRule(input));
    notifyChange("events");
  },

  /** Saves an edit made on one occurrence of a recurring event. */
  async updateOccurrence(id: string, occurrenceDate: string, edit: EventEdit, scope: EditScope): Promise<void> {
    const series = await getSeries(id);
    if (!series?.event.rrule) return;
    const { event } = series;
    const rule = event.rrule!;
    const { rrule: newRule, ...fields } = edit;

    if (scope === "this") {
      await putException(id, occurrenceDate, fields, event.timeZone);
      notifyChange("events");
      return;
    }

    const ruleKept = newRule === undefined;
    const before = occurrenceAt(series, occurrenceDate) ?? onDate(event, occurrenceDate);
    const editedStart = startDateOf(edit);
    // How far the user moved the occurrence, seen in the time zone of the edit.
    const shift = daysBetween(startDateOf({ ...before, timeZone: edit.timeZone }), editedStart);
    const seriesStart = startDateOf({ ...event, timeZone: edit.timeZone });
    const splits = scope === "following" && occurrenceDate > startDateOf(event);
    // The edited occurrence follows the series again.
    const rest = { ...series, exceptions: series.exceptions.filter((x) => x.occurrenceDate !== occurrenceDate) };
    await removeException(id, occurrenceDate);

    if (splits) {
      const rrule = ruleKept ? shiftRule(continueRuleFrom(rule, startDateOf(event), occurrenceDate), shift, editedStart) : newRule;
      await setRule(id, endRuleOn(rule, addDays(occurrenceDate, -1)));
      const newEventId = await insertEvent(alignToRule({ ...fields, rrule }));
      await carryExceptions(rest, newEventId, shift, ruleKept, occurrenceDate);
    } else if (newRule === null) {
      // No longer repeats: what stays is the occurrence the user was looking at.
      await carryExceptions(rest, id, 0, false);
      await writeEvent(id, { ...fields, rrule: null });
    } else {
      const newStart = addDays(seriesStart, shift);
      const rrule = ruleKept ? shiftRule(rule, shift, newStart) : newRule;
      await writeEvent(id, alignToRule(onDate({ ...fields, rrule }, newStart)));
      await carryExceptions(rest, id, shift, ruleKept);
    }
    notifyChange("events");
  },

  /** Deletes one occurrence, it and the following ones, or the whole series. Returns how to undo it. */
  async removeOccurrence(id: string, occurrenceDate: string, scope: EditScope): Promise<() => Promise<void>> {
    const series = await getSeries(id);
    if (!series?.event.rrule) return async () => {};
    const { event } = series;
    const rule = event.rrule!;

    if (scope === "this") {
      const previous = series.exceptions.find((x) => x.occurrenceDate === occurrenceDate);
      await putException(id, occurrenceDate, null, event.timeZone);
      notifyChange("events");
      return async () => {
        if (previous) await putException(id, occurrenceDate, previous.changed, event.timeZone);
        else await removeException(id, occurrenceDate);
        notifyChange("events");
      };
    }
    if (scope === "following" && occurrenceDate > startDateOf(event)) {
      // Changed occurrences after the cut would otherwise stay visible.
      const cut = series.exceptions.filter((x) => x.occurrenceDate >= occurrenceDate);
      await setRule(id, endRuleOn(rule, addDays(occurrenceDate, -1)));
      for (const x of cut) await removeException(id, x.occurrenceDate);
      notifyChange("events");
      return async () => {
        await setRule(id, rule);
        for (const x of cut) await putException(id, x.occurrenceDate, x.changed, event.timeZone);
        notifyChange("events");
      };
    }
    await this.remove(id);
    return () => this.restore(id);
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

  /** All events with their exceptions, by start. */
  async listAll(): Promise<EventSeries[]> {
    return (await loadSeries()).sort((a, b) => (a.event.start < b.event.start ? -1 : a.event.start > b.event.start ? 1 : 0));
  },

  /** Events that may need a reminder, with their exceptions. */
  async listForReminders(): Promise<EventSeries[]> {
    return (await loadSeries()).filter((s) => s.event.reminders.length > 0 || s.exceptions.some((x) => x.changed && x.changed.reminders.length > 0));
  },

  /** Newest first. A recurring event is found once, as its next occurrence. */
  async search(query: string, limit = 20): Promise<EventOccurrence[]> {
    const today = todayDate();
    return (await loadSeries())
      .filter(({ event: e }) => matchesQuery(query, e.title, e.description, e.location))
      .map((s) => nearestOccurrence(s, today))
      .filter((o): o is EventOccurrence => o !== null)
      .sort((a, b) => (a.start < b.start ? 1 : -1))
      .slice(0, limit);
  },
};
