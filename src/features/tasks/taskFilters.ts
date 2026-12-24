import { statusIdOf, type TaskStatus } from "../../data/taskStatusesRepository";
import type { Priority, Task } from "../../data/tasksRepository";
import { addDays } from "../../lib/time";

export type Scope = { kind: "all" } | { kind: "inbox" } | { kind: "project"; id: string };
export type StatusFilter = "active" | "completed" | "all";
export type DueFilter = "any" | "overdue" | "today" | "week" | "none";
export type Grouping = "due" | "project" | "priority" | "none";
export type Sorting = "due" | "priority" | "title" | "created";

export interface TaskFilter {
  scope: Scope;
  tagId: string | null;
  status: StatusFilter;
  /** Board column, null for any. */
  statusId: string | null;
  priority: Priority | null;
  due: DueFilter;
}

export const DEFAULT_FILTER: TaskFilter = { scope: { kind: "all" }, tagId: null, status: "active", statusId: null, priority: null, due: "any" };

export const isOverdue = (task: Task, today: string) => task.completedAt === null && task.dueDate !== null && task.dueDate < today;

export function filterTasks(tasks: Task[], f: TaskFilter, today: string, statuses: TaskStatus[] = []): Task[] {
  const weekEnd = addDays(today, 6);
  return tasks.filter((task) => {
    if (f.scope.kind === "inbox" && task.projectId !== null) return false;
    if (f.scope.kind === "project" && task.projectId !== f.scope.id) return false;
    if (f.tagId && !task.tagIds.includes(f.tagId)) return false;
    if (f.status === "active" && task.completedAt !== null) return false;
    if (f.status === "completed" && task.completedAt === null) return false;
    if (f.statusId !== null && statusIdOf(task, statuses) !== f.statusId) return false;
    if (f.priority !== null && task.priority !== f.priority) return false;
    switch (f.due) {
      case "overdue":
        return isOverdue(task, today);
      case "today":
        return task.dueDate !== null && task.dueDate <= today;
      case "week":
        return task.dueDate !== null && task.dueDate <= weekEnd;
      case "none":
        return task.dueDate === null;
      default:
        return true;
    }
  });
}

/** Plain code-point order (localeCompare would sort "~" before digits). */
const compareCodes = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Deadline sort key: dated tasks first, by date then time; undated last. */
const dueKey = (t: Task) => (t.dueDate ? `0${t.dueDate}${t.dueAt ?? "~"}` : "1");

export function sortTasks(tasks: Task[], sorting: Sorting, locale: string): Task[] {
  const byDue = (a: Task, b: Task) => compareCodes(dueKey(a), dueKey(b));
  const byPriority = (a: Task, b: Task) => b.priority - a.priority;
  const byCreated = (a: Task, b: Task) => compareCodes(b.createdAt, a.createdAt);
  const byTitle = (a: Task, b: Task) => a.title.localeCompare(b.title, locale, { sensitivity: "base" });
  const chains: Record<Sorting, ((a: Task, b: Task) => number)[]> = {
    due: [byDue, byPriority, byCreated],
    priority: [byPriority, byDue, byCreated],
    title: [byTitle, byDue],
    created: [byCreated],
  };
  const chain = chains[sorting];
  return [...tasks].sort((a, b) => {
    for (const compare of chain) {
      const result = compare(a, b);
      if (result !== 0) return result;
    }
    return 0;
  });
}

export type DueBucket = "overdue" | "today" | "tomorrow" | "week" | "later" | "none";

export function dueBucket(task: Task, today: string): DueBucket {
  if (!task.dueDate) return "none";
  if (task.dueDate < today) return isOverdue(task, today) ? "overdue" : "today";
  if (task.dueDate === today) return "today";
  if (task.dueDate === addDays(today, 1)) return "tomorrow";
  if (task.dueDate <= addDays(today, 6)) return "week";
  return "later";
}

const DUE_ORDER: DueBucket[] = ["overdue", "today", "tomorrow", "week", "later", "none"];

export interface TaskGroup {
  /** "due:today", "project:<id>", "project:", "priority:3", "all". */
  id: string;
  tasks: Task[];
}

/** Groups already sorted tasks; group order follows the grouping, task order is kept. */
export function groupTasks(tasks: Task[], grouping: Grouping, today: string, projectOrder: string[]): TaskGroup[] {
  if (grouping === "none") return tasks.length ? [{ id: "all", tasks }] : [];
  const keyOf = (t: Task) => {
    if (grouping === "due") return `due:${dueBucket(t, today)}`;
    if (grouping === "project") return `project:${t.projectId ?? ""}`;
    return `priority:${t.priority}`;
  };
  const order =
    grouping === "due"
      ? DUE_ORDER.map((b) => `due:${b}`)
      : grouping === "project"
        ? ["project:", ...projectOrder.map((id) => `project:${id}`)]
        : ["priority:3", "priority:2", "priority:1", "priority:0"];
  const groups = new Map<string, Task[]>(order.map((key) => [key, []]));
  for (const task of tasks) {
    const key = keyOf(task);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(task);
  }
  return [...groups].filter(([, list]) => list.length > 0).map(([id, list]) => ({ id, tasks: list }));
}
