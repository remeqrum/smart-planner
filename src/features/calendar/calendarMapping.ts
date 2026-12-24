import type { DayLabel } from "../../data/dayLabelsRepository";
import { occurrenceKey } from "../../data/eventSeries";
import type { EventInput, EventOccurrence, EventRange } from "../../data/eventsRepository";
import type { ColorItem } from "../../data/colorListRepository";
import type { Task } from "../../data/tasksRepository";
import type { TaskBlock } from "../../data/timeBlocksRepository";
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
  className?: string;
  editable?: boolean;
  extendedProps?: { block?: TaskBlock; dueTask?: { done: boolean } };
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

// Everything that is not an event has a prefix in its calendar id.
const PREFIXES = { label: "label:", block: "block:", due: "due:" } as const;

/** What is behind a calendar item. */
export function itemRef(itemId: string): { kind: "event" | keyof typeof PREFIXES; id: string } {
  for (const kind of ["label", "block", "due"] as const) {
    if (itemId.startsWith(PREFIXES[kind])) return { kind, id: itemId.slice(PREFIXES[kind].length) };
  }
  return { kind: "event", id: itemId };
}

const projectColor = (projectId: string | null, projects: Map<string, ColorItem>) =>
  (projectId && projects.get(projectId)?.color) || "var(--color-primary)";

/** Time planned for a task: tinted and hatched, so it does not look like an event. */
export function toBlockItem(block: TaskBlock, projects: Map<string, ColorItem>): CalendarItem {
  return {
    id: PREFIXES.block + block.id,
    title: block.title,
    start: block.start,
    end: block.end,
    allDay: false,
    color: projectColor(block.projectId, projects),
    contrastColor: "var(--color-ink)",
    className: "ui-fc-block",
    extendedProps: { block },
  };
}

/** A marker on the day a task is due. */
export function toDueItem(task: Task & { dueDate: string }, projects: Map<string, ColorItem>): CalendarItem {
  return {
    id: PREFIXES.due + task.id,
    title: task.title,
    start: task.dueDate,
    end: addDays(task.dueDate, 1),
    allDay: true,
    color: projectColor(task.projectId, projects),
    contrastColor: "var(--color-ink)",
    className: "ui-fc-due",
    editable: false,
    extendedProps: { dueTask: { done: task.completedAt !== null } },
  };
}

/** Day labels are shown as background events. */
export function toLabelItem(label: DayLabel): CalendarItem {
  return {
    id: PREFIXES.label + label.id,
    title: label.name,
    start: label.startDate,
    end: addDays(label.endDate, 1),
    allDay: true,
    color: label.color,
    contrastColor: "var(--color-ink)",
    display: "background",
  };
}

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
