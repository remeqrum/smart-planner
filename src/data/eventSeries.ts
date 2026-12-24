import { occurrenceOnOrAfter, occurrencesBetween } from "../lib/recurrence";
import { addDays, daysBetween, fromInstant, toInstant } from "../lib/time";

/**
 * A calendar event as the user edits it.
 * Timed: start and end are UTC instants, timeZone is where the event was planned.
 * All-day: start and end are dates (YYYY-MM-DD), end inclusive.
 */
export interface EventInput {
  title: string;
  description: string;
  location: string;
  categoryId: string | null;
  allDay: boolean;
  start: string;
  end: string;
  timeZone: string;
  /** Recurrence rule (see lib/recurrence.ts), null for a single event. */
  rrule: string | null;
  /** Minutes before the start; for all-day events the start counts as 09:00. */
  reminders: number[];
}

/** A stored event. For a recurring one, start and end are those of the first occurrence. */
export interface CalendarEvent extends EventInput {
  id: string;
}

/**
 * An event on a concrete date. Single events have occurrenceDate null. For recurring ones it is the
 * date the rule gives (in the event's time zone), which identifies the occurrence even after it moved.
 */
export interface EventOccurrence extends CalendarEvent {
  occurrenceDate: string | null;
}

/** Range to load: instants for timed events, dates (inclusive) for all-day events. */
export interface EventRange {
  startInstant: string;
  endInstant: string;
  startDate: string;
  endDate: string;
}

/** A cancelled or changed occurrence. `changed` is null when it was cancelled. */
export interface EventException {
  occurrenceDate: string;
  changed: Omit<EventInput, "rrule"> | null;
}

export interface EventSeries {
  event: CalendarEvent;
  exceptions: EventException[];
}

/** Local dates and times of an event in a zone (all-day events have no times). */
export function localSpan(e: Pick<EventInput, "allDay" | "start" | "end">, timeZone: string) {
  if (e.allDay) return { startDate: e.start, startTime: "", endDate: e.end, endTime: "" };
  const start = fromInstant(e.start, timeZone);
  const end = fromInstant(e.end, timeZone);
  return { startDate: start.date, startTime: start.time, endDate: end.date, endTime: end.time };
}

/** The same event moved so that it starts on `date`: wall-clock times and length in days stay. */
export function onDate<T extends Pick<EventInput, "allDay" | "start" | "end" | "timeZone">>(e: T, date: string): T {
  const span = localSpan(e, e.timeZone);
  if (span.startDate === date) return e;
  const endDate = addDays(date, daysBetween(span.startDate, span.endDate));
  if (e.allDay) return { ...e, start: date, end: endDate };
  return { ...e, start: toInstant(date, span.startTime, e.timeZone), end: toInstant(endDate, span.endTime, e.timeZone) };
}

export const startDateOf = (e: Pick<EventInput, "allDay" | "start" | "end" | "timeZone">) => localSpan(e, e.timeZone).startDate;

export function overlaps(e: Pick<EventInput, "allDay" | "start" | "end">, range: EventRange): boolean {
  return e.allDay ? e.start <= range.endDate && e.end >= range.startDate : e.start < range.endInstant && e.end > range.startInstant;
}

/** The occurrence for a rule date, with its changes applied; null when it was cancelled. */
export function occurrenceAt({ event, exceptions }: EventSeries, occurrenceDate: string): EventOccurrence | null {
  const exception = exceptions.find((x) => x.occurrenceDate === occurrenceDate);
  if (exception && !exception.changed) return null;
  if (exception?.changed) return { ...event, ...exception.changed, occurrenceDate };
  return { ...onDate(event, occurrenceDate), occurrenceDate };
}

/** All occurrences of a recurring event that touch the range. */
export function expandSeries(series: EventSeries, range: EventRange): EventOccurrence[] {
  const { event, exceptions } = series;
  if (!event.rrule) return [];
  const span = localSpan(event, event.timeZone);
  // One extra day on both sides covers the difference between the event's and the viewer's time zone.
  const from = addDays(range.startDate, -daysBetween(span.startDate, span.endDate) - 1);
  const to = addDays(range.endDate, 1);
  const dates = new Set(occurrencesBetween(event.rrule, span.startDate, from, to));
  // Changed occurrences may have moved into the range from far away.
  for (const x of exceptions) if (x.changed) dates.add(x.occurrenceDate);
  return [...dates]
    .map((date) => occurrenceAt(series, date))
    .filter((o): o is EventOccurrence => o !== null && overlaps(o, range));
}

/** The occurrence to show for a series as a whole: the next one from `today`, or else the first. */
export function nearestOccurrence(series: EventSeries, today: string): EventOccurrence | null {
  const { event } = series;
  if (!event.rrule) return { ...event, occurrenceDate: null };
  const start = startDateOf(event);
  let first: EventOccurrence | null = null;
  for (const from of [today, start]) {
    let date = occurrenceOnOrAfter(event.rrule, start, from);
    // Skip cancelled ones; the limit only guards against a series cancelled one by one.
    for (let i = 0; date && !first && i <= series.exceptions.length; i++) {
      first = occurrenceAt(series, date);
      date = occurrenceOnOrAfter(event.rrule, start, addDays(date, 1));
    }
    if (first) break;
  }
  return first;
}

/** Stable key for lists and for FullCalendar ids. */
export const occurrenceKey = (e: Pick<EventOccurrence, "id" | "occurrenceDate">) => (e.occurrenceDate ? `${e.id}/${e.occurrenceDate}` : e.id);

export function parseOccurrenceKey(key: string): { id: string; occurrenceDate: string | null } {
  const [id, occurrenceDate] = key.split("/");
  return { id, occurrenceDate: occurrenceDate ?? null };
}
