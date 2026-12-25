import { RRule } from "rrule";
import { Temporal } from "temporal-polyfill";
import { addDays, daysBetween } from "./time";

/**
 * Recurrence rules. A rule is an RFC 5545 RRULE string without DTSTART; the start date is kept
 * separately. Everything here works on plain dates (YYYY-MM-DD): the finest step is a day, and the
 * time of day is added later in the event's own time zone, so daylight saving never shifts events.
 */

export type Frequency = "none" | "daily" | "weekly" | "monthly" | "yearly";
/** Monthly: on the same date, on the same weekday counted from the start ("second Tuesday"), or on the last one. */
export type MonthlyBy = "date" | "nth" | "last";

/** What the recurrence editor edits. Weekdays are ISO numbers, 1 = Monday ... 7 = Sunday. */
export interface RecurrenceForm {
  frequency: Frequency;
  interval: number;
  weekdays: number[];
  monthlyBy: MonthlyBy;
  end: "never" | "until" | "count";
  until: string;
  count: number;
}

const DAY_CODES = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
export const MAX_INTERVAL = 99;
export const MAX_COUNT = 999;

const compact = (date: string) => date.replaceAll("-", "");
const expandDate = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
const pad = (n: number) => String(n).padStart(2, "0");

export function weekdayOf(date: string): number {
  return Temporal.PlainDate.from(date).dayOfWeek;
}

/** Which weekday of its month a date is: 1 = first ... 5 = fifth. */
export function nthOfMonth(date: string): number {
  return Math.ceil(Temporal.PlainDate.from(date).day / 7);
}

/** True when the date is the last such weekday of its month. */
export function isLastOfMonth(date: string): boolean {
  const d = Temporal.PlainDate.from(date);
  return d.day + 7 > d.daysInMonth;
}

function parseParts(rule: string): Map<string, string> {
  return new Map(
    rule
      .split(";")
      .filter(Boolean)
      .map((part) => part.split("=") as [string, string]),
  );
}

const RULE_VALUES: Record<string, RegExp> = {
  FREQ: /^(DAILY|WEEKLY|MONTHLY|YEARLY)$/,
  INTERVAL: /^[1-9]\d{0,3}$/,
  COUNT: /^[1-9]\d{0,3}$/,
  UNTIL: /^\d{8,}$/,
  BYDAY: /^(-?\d)?(MO|TU|WE|TH|FR|SA|SU)(,(MO|TU|WE|TH|FR|SA|SU))*$/,
  BYMONTH: /^\d{1,2}$/,
  BYMONTHDAY: /^\d{1,2}(,\d{1,2})*$/,
  BYSETPOS: /^-?\d{1,2}$/,
};

/** Only rules this app makes. Others from a foreign file, like INTERVAL=0 or every second, could freeze it. */
export function isKnownRule(rule: string): boolean {
  const parts = parseParts(rule);
  return parts.has("FREQ") && [...parts].every(([key, value]) => Object.hasOwn(RULE_VALUES, key) && RULE_VALUES[key].test(value ?? ""));
}

const joinParts = (parts: Map<string, string>) => [...parts].map(([k, v]) => `${k}=${v}`).join(";");

/** "31" would skip short months, so days 29-31 mean "that day or the last day of the month". */
function monthDayParts(day: number): [string, string][] {
  if (day <= 28) return [["BYMONTHDAY", String(day)]];
  const days = Array.from({ length: day - 27 }, (_, i) => 28 + i);
  return [
    ["BYMONTHDAY", days.join(",")],
    ["BYSETPOS", "-1"],
  ];
}

/** The parts that depend on the start date, for monthly and yearly rules. */
function anchorParts(frequency: Frequency, monthlyBy: MonthlyBy, startDate: string): [string, string][] {
  const d = Temporal.PlainDate.from(startDate);
  if (frequency === "yearly") return [["BYMONTH", String(d.month)], ...monthDayParts(d.day)];
  if (frequency !== "monthly") return [];
  if (monthlyBy === "date") return monthDayParts(d.day);
  const nth = nthOfMonth(startDate);
  // Not every month has a fifth weekday: that always means the last one.
  return [["BYDAY", `${monthlyBy === "last" || nth === 5 ? -1 : nth}${DAY_CODES[d.dayOfWeek - 1]}`]];
}

export function defaultRecurrence(startDate: string): RecurrenceForm {
  return {
    frequency: "none",
    interval: 1,
    weekdays: [weekdayOf(startDate)],
    monthlyBy: "date",
    end: "never",
    until: Temporal.PlainDate.from(startDate).add({ months: 3 }).toString(),
    count: 10,
  };
}

export function formFromRule(rule: string | null, startDate: string): RecurrenceForm {
  const base = defaultRecurrence(startDate);
  if (!rule) return base;
  const parts = parseParts(rule);
  const frequency = (parts.get("FREQ") ?? "daily").toLowerCase() as Frequency;
  const byDay = parts.get("BYDAY");
  const until = parts.get("UNTIL");
  const count = parts.get("COUNT");
  return {
    ...base,
    frequency,
    interval: Number(parts.get("INTERVAL") ?? 1),
    weekdays: frequency === "weekly" && byDay ? byDay.split(",").map((c) => DAY_CODES.indexOf(c) + 1) : base.weekdays,
    monthlyBy: frequency === "monthly" && byDay ? (byDay.startsWith("-1") ? "last" : "nth") : "date",
    end: until ? "until" : count ? "count" : "never",
    until: until ? expandDate(until) : base.until,
    count: count ? Number(count) : base.count,
  };
}

/** A rule repeating on the weekday of the old date follows the new date. */
export function moveRecurrence(r: RecurrenceForm, oldDate: string, newDate: string): RecurrenceForm {
  return r.weekdays.length === 1 && r.weekdays[0] === weekdayOf(oldDate) ? { ...r, weekdays: [weekdayOf(newDate)] } : r;
}

const clamp = (n: number, max: number) => Math.min(max, Math.max(1, Math.trunc(n) || 1));

export function buildRule(form: RecurrenceForm, startDate: string): string | null {
  if (form.frequency === "none") return null;
  const parts = new Map([["FREQ", form.frequency.toUpperCase()]]);
  const interval = clamp(form.interval, MAX_INTERVAL);
  if (interval > 1) parts.set("INTERVAL", String(interval));
  if (form.frequency === "weekly") {
    const days = form.weekdays.length > 0 ? form.weekdays : [weekdayOf(startDate)];
    parts.set("BYDAY", [...days].sort((a, b) => a - b).map((d) => DAY_CODES[d - 1]).join(","));
  }
  for (const [k, v] of anchorParts(form.frequency, form.monthlyBy, startDate)) parts.set(k, v);
  if (form.end === "until") parts.set("UNTIL", compact(form.until));
  if (form.end === "count") parts.set("COUNT", String(clamp(form.count, MAX_COUNT)));
  return joinParts(parts);
}

const toUtc = (date: string) => new Date(`${date}T00:00:00Z`);
const toDate = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

const compiled = new Map<string, RRule>();

function compile(rule: string, startDate: string): RRule {
  const key = `${startDate}|${rule}`;
  let result = compiled.get(key);
  if (!result) {
    const parts = parseParts(rule);
    const until = parts.get("UNTIL");
    parts.delete("UNTIL");
    result = new RRule({
      ...RRule.parseString(joinParts(parts)),
      dtstart: toUtc(startDate),
      until: until ? toUtc(expandDate(until)) : null,
      wkst: RRule.MO,
    });
    if (compiled.size > 500) compiled.clear();
    compiled.set(key, result);
  }
  return result;
}

/** Occurrence dates from `from` to `to`, both inclusive. */
export function occurrencesBetween(rule: string, startDate: string, from: string, to: string): string[] {
  if (to < from) return [];
  return compile(rule, startDate).between(toUtc(from), toUtc(to), true).map(toDate);
}

/** First occurrence on or after a date, or null when the rule has ended. */
export function occurrenceOnOrAfter(rule: string, startDate: string, date: string): string | null {
  const found = compile(rule, startDate).after(toUtc(date), true);
  return found ? toDate(found) : null;
}

/** Ends a rule on a date (inclusive), replacing any other end. */
export function endRuleOn(rule: string, lastDate: string): string {
  const parts = parseParts(rule);
  parts.delete("COUNT");
  parts.set("UNTIL", compact(lastDate));
  return joinParts(parts);
}

/** The same rule continued from a later occurrence: a COUNT loses the occurrences before `date`. */
export function continueRuleFrom(rule: string, startDate: string, date: string): string {
  const parts = parseParts(rule);
  const count = parts.get("COUNT");
  if (!count) return rule;
  const used = occurrencesBetween(rule, startDate, startDate, addDays(date, -1)).length;
  parts.set("COUNT", String(Math.max(1, Number(count) - used)));
  return joinParts(parts);
}

/** The rule after its start moves by `days` to `newStart` (dragging a whole series to another day). */
export function shiftRule(rule: string, days: number, newStart: string): string {
  if (days === 0) return rule;
  const parts = parseParts(rule);
  const form = formFromRule(rule, newStart);
  if (form.frequency === "weekly") {
    const moved = form.weekdays.map((d) => ((((d - 1 + days) % 7) + 7) % 7) + 1);
    parts.set("BYDAY", moved.sort((a, b) => a - b).map((d) => DAY_CODES[d - 1]).join(","));
  } else {
    for (const key of ["BYMONTH", "BYMONTHDAY", "BYSETPOS", "BYDAY"]) parts.delete(key);
    for (const [k, v] of anchorParts(form.frequency, form.monthlyBy, newStart)) parts.set(k, v);
  }
  const until = parts.get("UNTIL");
  if (until) parts.set("UNTIL", compact(addDays(expandDate(until), days)));
  return joinParts(parts);
}

/** Due date and rule of the next task after one due on `dueDate` is done; null when the rule has ended. */
export function nextRepeat(rule: string, dueDate: string, today: string): { dueDate: string; rule: string } | null {
  const dayAfter = addDays(dueDate, 1);
  const next = occurrenceOnOrAfter(rule, dueDate, daysBetween(dayAfter, today) > 0 ? today : dayAfter);
  return next ? { dueDate: next, rule: continueRuleFrom(rule, dueDate, next) } : null;
}

/** Details of a rule for describing it in words. */
export function monthDayOf(rule: string): number | null {
  const days = parseParts(rule).get("BYMONTHDAY");
  return days ? Math.max(...days.split(",").map(Number)) : null;
}

/** Position and ISO weekday of a "second Tuesday" rule; position -1 is the last one. */
export function monthWeekdayOf(rule: string): { position: number; weekday: number } | null {
  const match = /^(-?\d)([A-Z]{2})$/.exec(parseParts(rule).get("BYDAY") ?? "");
  return match ? { position: Number(match[1]), weekday: DAY_CODES.indexOf(match[2]) + 1 } : null;
}
