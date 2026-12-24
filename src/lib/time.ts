import { Temporal } from "temporal-polyfill";

/**
 * Date and time helpers. Conventions:
 * - a "date" is a local calendar date string, YYYY-MM-DD;
 * - a "time" is a local wall-clock time string, HH:MM;
 * - an "instant" is a UTC ISO 8601 string, e.g. 2026-12-09T08:30:00Z.
 */

export function systemTimeZone(): string {
  return Temporal.Now.timeZoneId();
}

/** The current moment as an instant. */
export function nowInstant(): string {
  return Temporal.Now.instant().toString({ smallestUnit: "millisecond" });
}

export function todayDate(timeZone = systemTimeZone()): string {
  return Temporal.Now.plainDateISO(timeZone).toString();
}

export function addDays(date: string, days: number): string {
  return Temporal.PlainDate.from(date).add({ days }).toString();
}

/** Whole days from a to b (b - a). */
export function daysBetween(a: string, b: string): number {
  return Temporal.PlainDate.from(a).until(Temporal.PlainDate.from(b), { largestUnit: "days" }).days;
}

export function toInstant(date: string, time: string, timeZone = systemTimeZone()): string {
  const zoned = Temporal.PlainDateTime.from(`${date}T${time}`).toZonedDateTime(timeZone);
  return zoned.toInstant().toString();
}

export function fromInstant(instant: string, timeZone = systemTimeZone()): { date: string; time: string } {
  const zoned = Temporal.Instant.from(instant).toZonedDateTimeISO(timeZone);
  return {
    date: zoned.toPlainDate().toString(),
    time: zoned.toPlainTime().toString({ smallestUnit: "minute" }),
  };
}

export function addMinutesToInstant(instant: string, minutes: number): string {
  return Temporal.Instant.from(instant).add({ minutes }).toString();
}

export function minutesBetween(a: string, b: string): number {
  return Temporal.Instant.from(a).until(Temporal.Instant.from(b), { largestUnit: "minutes" }).minutes;
}

/** UTC instants of the start of `date` and of the next day in the given zone. */
export function dayBounds(date: string, timeZone = systemTimeZone()): { start: string; end: string } {
  const start = Temporal.PlainDate.from(date).toZonedDateTime({ timeZone });
  return { start: start.toInstant().toString(), end: start.add({ days: 1 }).toInstant().toString() };
}

/** A JS Date (as FullCalendar gives it) to a local date string. */
export function dateOf(value: Date, timeZone = systemTimeZone()): string {
  return fromInstant(value.toISOString(), timeZone).date;
}

/** Converts a JS Date to a UTC instant string. */
export function instantOf(value: Date): string {
  return Temporal.Instant.fromEpochMilliseconds(value.getTime()).toString();
}

/** A JS Date for a local date at midnight (for display helpers that take Date). */
export function dateToJs(date: string): Date {
  const d = Temporal.PlainDate.from(date);
  return new Date(d.year, d.month - 1, d.day);
}

/** Rounds "now" up to the next half hour, as a local date and time. */
export function nextHalfHour(timeZone = systemTimeZone()): { date: string; time: string } {
  const now = Temporal.Now.zonedDateTimeISO(timeZone);
  const rounded = now.round({ smallestUnit: "minute", roundingIncrement: 30, roundingMode: "ceil" });
  return {
    date: rounded.toPlainDate().toString(),
    time: rounded.toPlainTime().toString({ smallestUnit: "minute" }),
  };
}
