import type { DayLabel } from "../../data/dayLabelsRepository";
import { occurrenceKey } from "../../data/eventSeries";
import type { EventInput, EventOccurrence, EventRange } from "../../data/eventsRepository";
import type { ColorItem } from "../../data/colorListRepository";
import { addDays, addMinutesToInstant, dateOf, instantOf } from "../../lib/time";
import { readableOn } from "../../theme/tokens";

/** The fields of a FullCalendar event input that the app uses. */
export interface CalendarItem {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  /** FullCalendar 7 names: event color and the text color on it. */
  color: string;
  contrastColor: string;
  display?: "background";
}

const DEFAULT_COLORS = {
  color: "var(--color-primary)",
  contrastColor: "var(--color-on-primary)",
};

export function colorsFor(categoryId: string | null, categories: Map<string, ColorItem>) {
  const category = categoryId ? categories.get(categoryId) : undefined;
  if (!category) return DEFAULT_COLORS;
  return { color: category.color, contrastColor: readableOn(category.color) };
}

/** FullCalendar wants an exclusive end for all-day events; the app stores it inclusive. */
export function toCalendarItem(e: EventOccurrence, categories: Map<string, ColorItem>): CalendarItem {
  return {
    id: occurrenceKey(e),
    title: e.title,
    start: e.start,
    end: e.allDay ? addDays(e.end, 1) : e.end,
    allDay: e.allDay,
    ...colorsFor(e.categoryId, categories),
  };
}

const LABEL_PREFIX = "label:";

/** Day labels are shown as background events. */
export function toLabelItem(label: DayLabel): CalendarItem {
  return {
    id: LABEL_PREFIX + label.id,
    title: label.name,
    start: label.startDate,
    end: addDays(label.endDate, 1),
    allDay: true,
    color: label.color,
    contrastColor: "var(--color-ink)",
    display: "background",
  };
}

/** Id of the day label behind a calendar item, or null for an event. */
export const labelIdOf = (itemId: string) => (itemId.startsWith(LABEL_PREFIX) ? itemId.slice(LABEL_PREFIX.length) : null);

/** Range to load for the dates FullCalendar shows (end exclusive). */
export function rangeOf(start: Date, end: Date, timeZone: string): EventRange {
  return {
    startInstant: instantOf(start),
    endInstant: instantOf(end),
    startDate: dateOf(start, timeZone),
    endDate: addDays(dateOf(end, timeZone), -1),
  };
}

/** New timing after a drag or resize. FullCalendar may drop the end when the event changes kind. */
export function movedEvent(
  original: EventInput,
  moved: { start: Date | null; end: Date | null; allDay: boolean },
  timeZone: string,
): EventInput {
  if (!moved.start) return original;
  if (moved.allDay) {
    const start = dateOf(moved.start, timeZone);
    const end = moved.end ? addDays(dateOf(moved.end, timeZone), -1) : start;
    return { ...original, allDay: true, start, end: end < start ? start : end, timeZone };
  }
  const start = instantOf(moved.start);
  const end = moved.end ? instantOf(moved.end) : addMinutesToInstant(start, 60);
  return { ...original, allDay: false, start, end, timeZone };
}
