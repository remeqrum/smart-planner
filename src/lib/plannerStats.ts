import { Temporal } from "temporal-polyfill";
import type { EventOccurrence } from "../data/eventsRepository";
import type { Task } from "../data/tasksRepository";
import type { TaskBlock } from "../data/timeBlocksRepository";
import { weekStartOf, type FirstDay } from "./habitStats";
import { addDays, dayBounds, daysBetween, fromInstant } from "./time";

/** Numbers behind the statistics screen. Dates are local YYYY-MM-DD, ends are inclusive. */

export type PeriodKind = "week" | "month" | "quarter" | "year";

export interface DateSpan {
  start: string;
  end: string;
}

export interface Period extends DateSpan {
  kind: PeriodKind;
  /** Columns of the charts: days of a week or month, weeks of a quarter, months of a year. */
  buckets: DateSpan[];
}

/** The period `offset` steps away from the one that contains `today`. */
export function periodAt(kind: PeriodKind, today: string, offset: number, firstDay: FirstDay): Period {
  if (kind === "week") {
    const start = addDays(weekStartOf(today, firstDay), offset * 7);
    return { kind, start, end: addDays(start, 6), buckets: days(start, addDays(start, 6)) };
  }
  const date = Temporal.PlainDate.from(today);
  const months = kind === "month" ? 1 : kind === "quarter" ? 3 : 12;
  const first = date.with({ day: 1, month: kind === "month" ? date.month : kind === "quarter" ? date.month - ((date.month - 1) % 3) : 1 }).add({ months: offset * months });
  const start = first.toString();
  const end = first.add({ months }).subtract({ days: 1 }).toString();
  if (kind === "month") return { kind, start, end, buckets: days(start, end) };
  if (kind === "quarter") return { kind, start, end, buckets: weeks(start, end, firstDay) };
  const buckets = Array.from({ length: 12 }, (_, i) => {
    const month = first.add({ months: i });
    return { start: month.toString(), end: month.add({ months: 1 }).subtract({ days: 1 }).toString() };
  });
  return { kind, start, end, buckets };
}

function days(start: string, end: string): DateSpan[] {
  return Array.from({ length: daysBetween(start, end) + 1 }, (_, i) => ({ start: addDays(start, i), end: addDays(start, i) }));
}

/** Weeks of the span, the first and the last one cut to fit. */
function weeks(start: string, end: string, firstDay: FirstDay): DateSpan[] {
  const list: DateSpan[] = [];
  for (let week = weekStartOf(start, firstDay); week <= end; week = addDays(week, 7)) {
    list.push({ start: week < start ? start : week, end: addDays(week, 6) > end ? end : addDays(week, 6) });
  }
  return list;
}

const inside = (date: string, span: DateSpan) => date >= span.start && date <= span.end;

/** What a period is compared with: the previous one, up to the same day while the period still goes on. */
export function comparedSpan(period: Period, previous: Period, today: string): DateSpan {
  if (!inside(today, period)) return previous;
  const end = addDays(previous.start, daysBetween(period.start, today));
  return { start: previous.start, end: end < previous.end ? end : previous.end };
}

/** An amount that belongs to a project, tag or category; null stands for "none". */
export interface Share {
  id: string | null;
  value: number;
}

function toShares(values: Map<string | null, number>): Share[] {
  return [...values].map(([id, value]) => ({ id, value })).sort((a, b) => b.value - a.value);
}

const addTo = (values: Map<string | null, number>, id: string | null, value: number) => void values.set(id, (values.get(id) ?? 0) + value);

export interface TaskStats {
  completed: number;
  /** Completed after the deadline. */
  late: number;
  buckets: { onTime: number; late: number }[];
  byProject: Share[];
}

function isLate(task: Task, completedOn: string): boolean {
  if (task.dueAt) return Date.parse(task.completedAt!) > Date.parse(task.dueAt);
  return task.dueDate !== null && completedOn > task.dueDate;
}

export function taskStats(tasks: Task[], span: DateSpan, buckets: DateSpan[], timeZone: string): TaskStats {
  const stats: TaskStats = { completed: 0, late: 0, buckets: buckets.map(() => ({ onTime: 0, late: 0 })), byProject: [] };
  const byProject = new Map<string | null, number>();
  for (const task of tasks) {
    if (!task.completedAt) continue;
    const date = fromInstant(task.completedAt, timeZone).date;
    if (!inside(date, span)) continue;
    const late = isLate(task, date);
    stats.completed++;
    if (late) stats.late++;
    const bucket = stats.buckets[buckets.findIndex((b) => inside(date, b))];
    if (bucket) bucket[late ? "late" : "onTime"]++;
    addTo(byProject, task.projectId, 1);
  }
  return { ...stats, byProject: toShares(byProject) };
}

export interface TimeStats {
  /** All values are minutes. */
  total: number;
  buckets: { events: number; blocks: number }[];
  byCategory: Share[];
  byProject: Share[];
  /** A block of a task with several tags counts for each of them. */
  byTag: Share[];
}

/** Planned time from events with a start time and from time blocks of tasks. All-day events have no length. */
export function timeStats(events: EventOccurrence[], blocks: TaskBlock[], tagsOfTask: ReadonlyMap<string, string[]>, span: DateSpan, buckets: DateSpan[], timeZone: string): TimeStats {
  const range = (s: DateSpan) => ({ from: Date.parse(dayBounds(s.start, timeZone).start), to: Date.parse(dayBounds(s.end, timeZone).end) });
  const whole = range(span);
  const ranges = buckets.map(range);
  const minutesIn = (item: { start: string; end: string }, r: { from: number; to: number }) =>
    Math.max(0, Math.min(Date.parse(item.end), r.to) - Math.max(Date.parse(item.start), r.from)) / 60_000;

  const stats = { total: 0, buckets: buckets.map(() => ({ events: 0, blocks: 0 })) };
  const byCategory = new Map<string | null, number>();
  const byProject = new Map<string | null, number>();
  const byTag = new Map<string | null, number>();

  const count = (item: { start: string; end: string }, series: "events" | "blocks"): number => {
    const minutes = minutesIn(item, whole);
    if (minutes === 0) return 0;
    stats.total += minutes;
    ranges.forEach((r, i) => (stats.buckets[i][series] += minutesIn(item, r)));
    return minutes;
  };
  for (const event of events) {
    if (event.allDay) continue;
    const minutes = count(event, "events");
    if (minutes > 0) addTo(byCategory, event.categoryId, minutes);
  }
  for (const block of blocks) {
    const minutes = count(block, "blocks");
    if (minutes === 0) continue;
    addTo(byProject, block.projectId, minutes);
    const tags = tagsOfTask.get(block.taskId) ?? [];
    for (const tag of tags.length > 0 ? tags : [null]) addTo(byTag, tag, minutes);
  }
  return { ...stats, byCategory: toShares(byCategory), byProject: toShares(byProject), byTag: toShares(byTag) };
}
