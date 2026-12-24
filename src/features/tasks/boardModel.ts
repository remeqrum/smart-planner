import { isDoneStatus, statusIdOf, type TaskStatus } from "../../data/taskStatusesRepository";
import type { Task } from "../../data/tasksRepository";

/** Task ids by column id, in the order they are shown. */
export type BoardColumns = Record<string, string[]>;

/** Open columns follow the order set by the user, "done" starts with the latest completed tasks. */
export function boardColumns(tasks: Task[], statuses: TaskStatus[]): BoardColumns {
  const doneId = statuses.find(isDoneStatus)?.id;
  const groups = new Map<string, Task[]>(statuses.map((s) => [s.id, []]));
  for (const task of tasks) {
    const id = statusIdOf(task, statuses);
    if (id) groups.get(id)?.push(task);
  }
  const compare = (statusId: string) => (a: Task, b: Task) =>
    statusId === doneId ? (b.completedAt ?? "").localeCompare(a.completedAt ?? "") : a.boardOrder - b.boardOrder;
  return Object.fromEntries([...groups].map(([id, list]) => [id, list.sort(compare(id)).map((t) => t.id)]));
}

export interface BoardPlace {
  statusId: string;
  /** Neighbours in the column, null at its edges. */
  beforeId: string | null;
  afterId: string | null;
}

export function placeOf(columns: BoardColumns, taskId: string): BoardPlace | null {
  for (const [statusId, ids] of Object.entries(columns)) {
    const index = ids.indexOf(taskId);
    if (index >= 0) return { statusId, beforeId: ids[index - 1] ?? null, afterId: ids[index + 1] ?? null };
  }
  return null;
}
