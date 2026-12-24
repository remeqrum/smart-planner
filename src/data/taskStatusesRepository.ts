import { notifyChange } from "./changes";
import { getDb } from "./db";
import { newId, nowUtc } from "./records";

export type BuiltinStatus = "todo" | "doing" | "done";

/** A column of the task board. */
export interface TaskStatus {
  id: string;
  /** Empty for a default column that was not renamed: show the translated name of `builtin`. */
  name: string;
  builtin: BuiltinStatus | null;
}

export const isDoneStatus = (status: TaskStatus) => status.builtin === "done";

/**
 * The column a task is in. Completion decides it for done tasks. An open task without a status,
 * or with a deleted one, is in "to do", wherever that column stands; without it, in the first one.
 */
export function statusIdOf(task: { statusId: string | null; completedAt: string | null }, statuses: TaskStatus[]): string | undefined {
  if (task.completedAt !== null) return statuses.find(isDoneStatus)?.id;
  const open = statuses.filter((s) => !isDoneStatus(s));
  return (open.find((s) => s.id === task.statusId) ?? open.find((s) => s.builtin === "todo") ?? open[0])?.id;
}

export const taskStatusesRepository = {
  /** Columns from left to right; "done" is always the last one. */
  async list(): Promise<TaskStatus[]> {
    const db = await getDb();
    return db.select<TaskStatus>(
      "SELECT id, name, builtin FROM task_statuses WHERE deleted_at IS NULL ORDER BY COALESCE(builtin, '') = 'done', sort_order",
    );
  },

  async create(name: string): Promise<TaskStatus> {
    const db = await getDb();
    const now = nowUtc();
    const id = newId();
    const [{ next }] = await db.select<{ next: number }>("SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM task_statuses");
    await db.execute("INSERT INTO task_statuses (id, name, sort_order, created_at, updated_at) VALUES ($1, $2, $3, $4, $5)", [
      id,
      name.trim(),
      next,
      now,
      now,
    ]);
    notifyChange("taskStatuses");
    return { id, name: name.trim(), builtin: null };
  },

  async rename(id: string, name: string): Promise<void> {
    const db = await getDb();
    await db.execute("UPDATE task_statuses SET name = $1, updated_at = $2 WHERE id = $3", [name.trim(), nowUtc(), id]);
    notifyChange("taskStatuses");
  },

  /** Sets the order of the open columns. */
  async reorder(ids: string[]): Promise<void> {
    const db = await getDb();
    const now = nowUtc();
    for (const [index, id] of ids.entries()) {
      await db.execute("UPDATE task_statuses SET sort_order = $1, updated_at = $2 WHERE id = $3", [index + 1, now, id]);
    }
    notifyChange("taskStatuses");
  },

  /** Tasks of a deleted column show up in "to do", and go back when it is restored. */
  async remove(id: string): Promise<void> {
    const db = await getDb();
    const now = nowUtc();
    await db.execute("UPDATE task_statuses SET deleted_at = $1, updated_at = $2 WHERE id = $3", [now, now, id]);
    notifyChange("taskStatuses");
  },

  async restore(id: string): Promise<void> {
    const db = await getDb();
    await db.execute("UPDATE task_statuses SET deleted_at = NULL, updated_at = $1 WHERE id = $2", [nowUtc(), id]);
    notifyChange("taskStatuses");
  },
};
