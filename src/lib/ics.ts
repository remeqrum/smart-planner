import { Temporal } from "temporal-polyfill";
import type { EventInput, EventSeries } from "../data/eventSeries";
import { localSpan, onDate, startDateOf } from "../data/eventSeries";
import { occurrenceOnOrAfter } from "./recurrence";
import { addDays, toInstant } from "./time";

/** Writes events as an iCalendar file (RFC 5545) that other calendars can import. */

const ALL_DAY_REMINDER_MINUTES = 9 * 60;

const basic = (text: string) => text.replaceAll("-", "").replaceAll(":", "");
const utc = (instant: string) => `${basic(Temporal.Instant.from(instant).toString({ smallestUnit: "second" }))}`;
const local = (date: string, time: string) => `${basic(date)}T${basic(time)}00`;
const escapeText = (text: string) => text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r\n|\r|\n/g, "\\n");

/** Lines are at most 75 bytes long, the rest goes to lines that start with a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  let result = "";
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      result += "\r\n ";
      bytes = 1;
    }
    result += char;
    bytes += size;
  }
  return result;
}

type Times = Pick<EventInput, "allDay" | "start" | "end" | "timeZone">;

/** DTSTART or RECURRENCE-ID of an occurrence that starts on a date at the time of the series. */
function occurrenceStart(series: Times, date: string): string {
  if (series.allDay) return `;VALUE=DATE:${basic(date)}`;
  return `;TZID=${series.timeZone}:${local(date, localSpan(series, series.timeZone).startTime)}`;
}

/** Local time with a zone for repeating events, so they do not move with daylight saving. UTC for the others. */
function timeLines(e: Times, repeats: boolean): string[] {
  if (e.allDay) return [`DTSTART;VALUE=DATE:${basic(e.start)}`, `DTEND;VALUE=DATE:${basic(addDays(e.end, 1))}`];
  if (!repeats) return [`DTSTART:${utc(e.start)}`, `DTEND:${utc(e.end)}`];
  const span = localSpan(e, e.timeZone);
  return [`DTSTART;TZID=${e.timeZone}:${local(span.startDate, span.startTime)}`, `DTEND;TZID=${e.timeZone}:${local(span.endDate, span.endTime)}`];
}

/** Our UNTIL is the last local day; an event with a time needs a moment in UTC. */
function ruleLine(rrule: string, e: Times): string {
  const rule = rrule.replace(/UNTIL=(\d{4})(\d{2})(\d{2})/, (whole, y, m, d) =>
    e.allDay ? whole : `UNTIL=${utc(Temporal.Instant.from(toInstant(addDays(`${y}-${m}-${d}`, 1), "00:00", e.timeZone)).subtract({ seconds: 1 }).toString())}`,
  );
  return `RRULE:${rule}`;
}

function duration(minutes: number): string {
  const n = Math.abs(minutes);
  return `${minutes < 0 ? "-" : ""}PT${n}M`;
}

function detailLines(e: Omit<EventInput, "rrule">, categories: ReadonlyMap<string, string>): string[] {
  const category = e.categoryId ? categories.get(e.categoryId) : undefined;
  return [
    `SUMMARY:${escapeText(e.title)}`,
    ...(e.description ? [`DESCRIPTION:${escapeText(e.description)}`] : []),
    ...(e.location ? [`LOCATION:${escapeText(e.location)}`] : []),
    ...(category ? [`CATEGORIES:${escapeText(category)}`] : []),
    ...e.reminders.flatMap((minutes) => [
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeText(e.title)}`,
      `TRIGGER:${duration((e.allDay ? ALL_DAY_REMINDER_MINUTES : 0) - minutes)}`,
      "END:VALARM",
    ]),
  ];
}

/** Other calendars always count DTSTART as an occurrence, so a series starts on the first date of its rule. */
function startOnRule(event: EventSeries["event"]): EventSeries["event"] {
  if (!event.rrule) return event;
  const start = startDateOf(event);
  return onDate(event, occurrenceOnOrAfter(event.rrule, start, start) ?? start);
}

function eventLines({ event: stored, exceptions }: EventSeries, categories: ReadonlyMap<string, string>, stamp: string): string[] {
  const event = startOnRule(stored);
  const head = ["BEGIN:VEVENT", `UID:${event.id}@smart-planner`, `DTSTAMP:${stamp}`];
  const repeats = event.rrule !== null;
  const lines = [...head, ...timeLines(event, repeats)];
  if (event.rrule) {
    lines.push(ruleLine(event.rrule, event));
    for (const x of exceptions) if (!x.changed) lines.push(`EXDATE${occurrenceStart(event, x.occurrenceDate)}`);
  }
  lines.push(...detailLines(event, categories), "END:VEVENT");
  if (!event.rrule) return lines;
  for (const { occurrenceDate, changed } of exceptions) {
    if (!changed) continue;
    lines.push(...head, `RECURRENCE-ID${occurrenceStart(event, occurrenceDate)}`, ...timeLines(changed, false), ...detailLines(changed, categories), "END:VEVENT");
  }
  return lines;
}

const DAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

/** Clock changes of a zone from the given date on. The last known ones repeat every year. */
function zoneLines(timeZone: string, from: string, today: string): string[] {
  const offset = (z: Temporal.ZonedDateTime) => {
    const [sign, h, m] = [z.offset[0], z.offset.slice(1, 3), z.offset.slice(4, 6)];
    return `${sign}${h}${m}`;
  };
  const start = Temporal.PlainDate.from(from).subtract({ years: 1 }).toZonedDateTime(timeZone);
  const end = Temporal.PlainDate.from(from > today ? from : today).add({ years: 2 }).toZonedDateTime(timeZone);
  const changes: Temporal.ZonedDateTime[] = [];
  for (let next = start.getTimeZoneTransition("next"); next && Temporal.ZonedDateTime.compare(next, end) < 0; next = next.getTimeZoneTransition("next")) changes.push(next);

  // Some zones have given up changing their clocks.
  const goesOn = changes.length >= 2 && end.getTimeZoneTransition("next") !== null;

  const lines = ["BEGIN:VTIMEZONE", `TZID:${timeZone}`];
  if (changes.length === 0) {
    lines.push("BEGIN:STANDARD", "DTSTART:19700101T000000", `TZOFFSETFROM:${offset(start)}`, `TZOFFSETTO:${offset(start)}`, "END:STANDARD");
  }
  changes.forEach((change, i) => {
    const before = change.subtract({ nanoseconds: 1 });
    const summer = change.offsetNanoseconds > before.offsetNanoseconds;
    // DTSTART is the wall clock before the change.
    const wall = change.toInstant().toZonedDateTimeISO(before.offset).toPlainDateTime();
    const lastWeek = wall.day + 7 > wall.daysInMonth;
    const day = `${lastWeek ? -1 : Math.ceil(wall.day / 7)}${DAYS[wall.dayOfWeek - 1]}`;
    const kind = summer ? "DAYLIGHT" : "STANDARD";
    lines.push(`BEGIN:${kind}`, `DTSTART:${local(wall.toPlainDate().toString(), wall.toPlainTime().toString({ smallestUnit: "minute" }))}`);
    if (goesOn && i >= changes.length - 2) lines.push(`RRULE:FREQ=YEARLY;BYMONTH=${wall.month};BYDAY=${day}`);
    lines.push(`TZOFFSETFROM:${offset(before)}`, `TZOFFSETTO:${offset(change)}`, `END:${kind}`);
  });
  return [...lines, "END:VTIMEZONE"];
}

/** `categories` are names by id, `now` is an instant. */
export function eventsToIcs(series: EventSeries[], categories: ReadonlyMap<string, string>, now: string): string {
  const zones = new Map<string, string>();
  for (const { event } of series) {
    if (!event.rrule || event.allDay) continue;
    const { startDate } = localSpan(event, event.timeZone);
    const known = zones.get(event.timeZone);
    if (!known || startDate < known) zones.set(event.timeZone, startDate);
  }
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Smart Planner//Smart Planner//EN",
    "CALSCALE:GREGORIAN",
    ...[...zones].flatMap(([zone, from]) => zoneLines(zone, from, now.slice(0, 10))),
    ...series.flatMap((s) => eventLines(s, categories, utc(now))),
    "END:VCALENDAR",
  ];
  return lines.map((line) => `${fold(line)}\r\n`).join("");
}
