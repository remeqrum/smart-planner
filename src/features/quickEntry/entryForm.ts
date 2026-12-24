import type { ColorItem } from "../../data/colorListRepository";
import type { Priority } from "../../data/tasksRepository";
import { defaultRecurrence, type RecurrenceForm } from "../../lib/recurrence";
import type { ParsedPhrase } from "../../lib/quickEntry/parsePhrase";
import { normalizeForSearch } from "../../lib/search";
import { addDays } from "../../lib/time";
import type { EventForm } from "../calendar/eventForm";
import type { TaskForm } from "../tasks/taskForm";

/** What the preview shows and lets the user correct. */
export interface EntryForm {
  kind: "event" | "task";
  title: string;
  /** YYYY-MM-DD, "" for a task without a deadline. */
  date: string;
  /** HH:MM, "" for a whole day. */
  time: string;
  endDate: string;
  endTime: string;
  recurrence: RecurrenceForm;
  categoryId: string | null;
  projectId: string | null;
  tagIds: string[];
  priority: Priority;
}

export interface EntryLists {
  categories: ColorItem[];
  projects: ColorItem[];
  tags: ColorItem[];
}

/** Projects and tags that do not exist yet have ids made of their names until they are saved. */
const NEW = "new:";
export const newItemId = (name: string) => NEW + name;
export const newItemName = (id: string) => (id.startsWith(NEW) ? id.slice(NEW.length) : null);

export function findByName(items: ColorItem[], name: string): ColorItem | undefined {
  return items.find((i) => normalizeForSearch(i.name) === normalizeForSearch(name));
}

function plusHour(date: string, time: string): { endDate: string; endTime: string } {
  const hour = Number(time.slice(0, 2)) + 1;
  return { endDate: hour === 24 ? addDays(date, 1) : date, endTime: `${String(hour % 24).padStart(2, "0")}${time.slice(2)}` };
}

export function entryFromPhrase(p: ParsedPhrase, lists: EntryLists, today: string): EntryForm {
  const idIn = (items: ColorItem[], name: string) => findByName(items, name)?.id ?? newItemId(name);
  // Events have a category instead of tags and projects: take one with the same name.
  const names = [...p.tags, ...(p.project ? [p.project] : [])];
  const category = names.map((name) => findByName(lists.categories, name)).find((c) => c !== undefined);
  return {
    kind: p.kind,
    title: p.title,
    date: p.date ?? "",
    time: p.time ?? "",
    endDate: p.endDate ?? p.date ?? "",
    endTime: p.endTime ?? "",
    recurrence: p.recurrence ?? defaultRecurrence(p.date ?? today),
    categoryId: category?.id ?? null,
    projectId: p.project ? idIn(lists.projects, p.project) : null,
    tagIds: [...new Set(p.tags.map((name) => idIn(lists.tags, name)))],
    priority: p.priority,
  };
}

/** An event always has a day and, when it is not all-day, an end. */
export function completeEntry(f: EntryForm, today: string): EntryForm {
  if (f.kind === "task") return f.date ? f : { ...f, time: "" };
  const date = f.date || today;
  const endDate = f.endDate || date;
  if (!f.time || f.endTime) return { ...f, date, endDate };
  return { ...f, date, ...plusHour(date, f.time) };
}

export function toEventForm(f: EntryForm): EventForm {
  return {
    title: f.title,
    description: "",
    location: "",
    categoryId: f.categoryId,
    reminders: [],
    allDay: f.time === "",
    startDate: f.date,
    startTime: f.time || "09:00",
    endDate: f.endDate,
    endTime: f.endTime || "10:00",
    recurrence: f.recurrence,
  };
}

export function toTaskForm(f: EntryForm, projectId: string | null, tagIds: string[]): TaskForm {
  return {
    title: f.title,
    description: "",
    projectId,
    priority: f.priority,
    dueDate: f.date,
    dueTime: f.time,
    tagIds,
    statusId: null,
    completed: false,
    recurrence: f.recurrence,
  };
}
