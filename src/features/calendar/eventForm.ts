import type { EventInput } from "../../data/eventsRepository";
import { buildRule, defaultRecurrence, formFromRule, moveRecurrence, occurrenceOnOrAfter, type RecurrenceForm } from "../../lib/recurrence";
import { addDays, addMinutesToInstant, daysBetween, fromInstant, minutesBetween, nextHalfHour, toInstant } from "../../lib/time";

/** What the event dialog edits: local dates and times, converted to UTC on save. */
export interface EventForm {
  title: string;
  description: string;
  location: string;
  categoryId: string | null;
  allDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  recurrence: RecurrenceForm;
  /** Minutes before the start. */
  reminders: number[];
}

/** Prefill for a new event: instants for timed, dates (end inclusive) for all-day. */
export interface EventDraft {
  allDay?: boolean;
  start?: string;
  end?: string;
}

const DEFAULT_MINUTES = 60;

export function formFromEvent(e: EventInput, timeZone: string): EventForm {
  const base = { title: e.title, description: e.description, location: e.location, categoryId: e.categoryId, reminders: e.reminders };
  if (e.allDay) {
    const recurrence = formFromRule(e.rrule, e.start);
    return { ...base, allDay: true, startDate: e.start, endDate: e.end, startTime: "09:00", endTime: "10:00", recurrence };
  }
  const start = fromInstant(e.start, timeZone);
  const end = fromInstant(e.end, timeZone);
  const recurrence = formFromRule(e.rrule, start.date);
  return { ...base, recurrence, allDay: false, startDate: start.date, startTime: start.time, endDate: end.date, endTime: end.time };
}

export function formFromDraft(draft: EventDraft, timeZone: string): EventForm {
  const empty = { title: "", description: "", location: "", categoryId: null, reminders: [] };
  if (draft.allDay && draft.start) {
    const end = draft.end ?? draft.start;
    return { ...empty, allDay: true, startDate: draft.start, endDate: end, startTime: "09:00", endTime: "10:00", recurrence: defaultRecurrence(draft.start) };
  }
  const startInstant = draft.start ?? toInstant(nextHalfHour(timeZone).date, nextHalfHour(timeZone).time, timeZone);
  const endInstant = draft.end ?? addMinutesToInstant(startInstant, DEFAULT_MINUTES);
  return formFromEvent({ ...empty, allDay: false, start: startInstant, end: endInstant, timeZone, rrule: null }, timeZone);
}

export type EventFormError = "titleRequired" | "endBeforeStart" | "neverHappens";

export function validateEventForm(f: EventForm, timeZone: string): EventFormError | null {
  if (f.title.trim() === "") return "titleRequired";
  if (f.allDay) {
    if (f.endDate < f.startDate) return "endBeforeStart";
  } else {
    const start = toInstant(f.startDate, f.startTime, timeZone);
    const end = toInstant(f.endDate, f.endTime, timeZone);
    if (minutesBetween(start, end) <= 0) return "endBeforeStart";
  }
  const rule = buildRule(f.recurrence, f.startDate);
  return rule && !occurrenceOnOrAfter(rule, f.startDate, f.startDate) ? "neverHappens" : null;
}

/** Converts a valid form to repository input. */
export function eventFromForm(f: EventForm, timeZone: string): EventInput {
  const base = {
    title: f.title.trim(),
    description: f.description,
    location: f.location.trim(),
    categoryId: f.categoryId,
    timeZone,
    rrule: buildRule(f.recurrence, f.startDate),
    reminders: f.reminders,
  };
  if (f.allDay) return { ...base, allDay: true, start: f.startDate, end: f.endDate };
  return {
    ...base,
    allDay: false,
    start: toInstant(f.startDate, f.startTime, timeZone),
    end: toInstant(f.endDate, f.endTime, timeZone),
  };
}

/** Reminders for all-day events are whole days; shorter ones are dropped when an event becomes all-day. */
export function setAllDay(f: EventForm, allDay: boolean): EventForm {
  return { ...f, allDay, reminders: allDay ? f.reminders.filter((m) => m % 1440 === 0) : f.reminders };
}

/** Moves the start and keeps the duration, like most calendars do. */
export function moveStart(form: EventForm, startDate: string, startTime: string, timeZone: string): EventForm {
  const f = { ...form, recurrence: moveRecurrence(form.recurrence, form.startDate, startDate) };
  if (f.allDay) {
    const days = Math.max(0, daysBetween(f.startDate, f.endDate));
    return { ...f, startDate, endDate: addDays(startDate, days) };
  }
  const oldStart = toInstant(f.startDate, f.startTime, timeZone);
  const oldEnd = toInstant(f.endDate, f.endTime, timeZone);
  const duration = Math.max(minutesBetween(oldStart, oldEnd), 0) || DEFAULT_MINUTES;
  const newEnd = fromInstant(addMinutesToInstant(toInstant(startDate, startTime, timeZone), duration), timeZone);
  return { ...f, startDate, startTime, endDate: newEnd.date, endTime: newEnd.time };
}
