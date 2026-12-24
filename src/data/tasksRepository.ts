import { nextRepeat } from "../lib/recurrence";
import { matchesQuery } from "../lib/search";
import { fromInstant, toInstant, todayDate } from "../lib/time";
import { notifyChange } from "./changes";
import { getDb } from "./db";
import { newId, nowUtc } from "./records";

export type Priority = 0 | 1 | 2 | 3;

export interface Task {
  id: string;
  title: string;
  description: string;
  projectId: string | null;
  priority: Priority;
  /** Local deadline date, YYYY-MM-DD. */
  dueDate: string | null;
  /** UTC instant, only when the deadline has a time. */
  dueAt: string | null;
  timeZone: string;
  /** Recurrence rule (see lib/recurrence.ts) counted from dueDate; needs a due date. */
  rrule: string | null;
  completedAt: string | null;
  createdAt: string;
  tagIds: string[];
  checklistTotal: number;
  checklistDone: number;
}

export type TaskInput = Pick<Task, "title" | "description" | "projectId" | "priority" | "dueDate" | "dueAt" | "timeZone" | "rrule">;

export interface ChecklistItem {
  id: string;
  title: string;
  done: boolean;
}

interface TaskRow {
  id: string;
  title: string;
  description: string;
  project_id: string | null;
  priority: number;
  due_date: string | null;
  due_at: string | null;
  time_zone: string;
  rrule: string | null;
  completed_at: string | null;
  created_at: string;
  tag_ids: string | null;
  checklist_total: number;
  checklist_done: number;
}

const SELECT_TASKS = `
  SELECT t.id, t.title, t.description, t.project_id, t.priority, t.due_date, t.due_at,
         t.time_zone, t.rrule, t.completed_at, t.created_at,
         (SELECT GROUP_CONCAT(tt.tag_id) FROM task_tags tt
            JOIN tags g ON g.id = tt.tag_id AND g.deleted_at IS NULL
           WHERE tt.task_id = t.id AND tt.deleted_at IS NULL) AS tag_ids,
         (SELECT COUNT(*) FROM checklist_items c
           WHERE c.task_id = t.id AND c.deleted_at IS NULL) AS checklist_total,
         (SELECT COUNT(*) FROM checklist_items c
           WHERE c.task_id = t.id AND c.deleted_at IS NULL AND c.done = 1) AS checklist_done
  FROM tasks t`;

function fromRow(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    projectId: row.project_id,
    priority: Math.min(3, Math.max(0, row.priority)) as Priority,
    dueDate: row.due_date,
    dueAt: row.due_at,
    timeZone: row.time_zone,
    rrule: row.rrule,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    tagIds: row.tag_ids ? row.tag_ids.split(",") : [],
    checklistTotal: Number(row.checklist_total),
    checklistDone: Number(row.checklist_done),
  };
}

async function touch(taskId: string, now: string): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE tasks SET updated_at = $1 WHERE id = $2", [now, taskId]);
}

/** Creates the next task of a repeating one, with the same tags and an unchecked checklist. */
async function spawnNext(id: string): Promise<string | null> {
  const db = await getDb();
  const task = await tasksRepository.get(id);
  if (!task?.rrule || !task.dueDate) return null;
  const existing = await db.select("SELECT id FROM tasks WHERE spawned_from = $1 AND deleted_at IS NULL", [id]);
  if (existing.length > 0) return null;
  const next = nextRepeat(task.rrule, task.dueDate, todayDate());
  if (!next) return null;
  const dueAt = task.dueAt ? toInstant(next.dueDate, fromInstant(task.dueAt, task.timeZone).time, task.timeZone) : null;
  const created = await tasksRepository.create({ ...task, dueDate: next.dueDate, dueAt, rrule: next.rule }, task.tagIds);
  await db.execute("UPDATE tasks SET spawned_from = $1 WHERE id = $2", [id, created.id]);
  for (const item of await tasksRepository.listChecklist(id)) await tasksRepository.addChecklistItem(created.id, item.title);
  return next.dueDate;
}

export const tasksRepository = {
  /** All live tasks. Projects that were deleted read as "no project". */
  async list(): Promise<Task[]> {
    const db = await getDb();
    const rows = await db.select<TaskRow>(
      `${SELECT_TASKS}
       WHERE t.deleted_at IS NULL
       ORDER BY t.sort_order`,
    );
    const projectIds = new Set(
      (await db.select<{ id: string }>("SELECT id FROM projects WHERE deleted_at IS NULL")).map((p) => p.id),
    );
    return rows.map(fromRow).map((t) => (t.projectId && !projectIds.has(t.projectId) ? { ...t, projectId: null } : t));
  },

  async get(id: string): Promise<Task | null> {
    const db = await getDb();
    const rows = await db.select<TaskRow>(`${SELECT_TASKS} WHERE t.id = $1 AND t.deleted_at IS NULL`, [id]);
    return rows[0] ? fromRow(rows[0]) : null;
  },

  async create(input: TaskInput, tagIds: string[] = []): Promise<Task> {
    const db = await getDb();
    const id = newId();
    const now = nowUtc();
    const [{ next }] = await db.select<{ next: number }>(
      "SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM tasks",
    );
    await db.execute(
      `INSERT INTO tasks (id, title, description, project_id, priority, due_date, due_at, time_zone, rrule,
         sort_order, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [id, input.title.trim(), input.description, input.projectId, input.priority, input.dueDate, input.dueAt, input.timeZone, input.rrule, next, now, now],
    );
    if (tagIds.length > 0) await this.setTags(id, tagIds);
    notifyChange("tasks");
    return { ...input, id, title: input.title.trim(), completedAt: null, createdAt: now, tagIds, checklistTotal: 0, checklistDone: 0 };
  },

  async update(id: string, input: TaskInput): Promise<void> {
    const db = await getDb();
    await db.execute(
      `UPDATE tasks SET title = $1, description = $2, project_id = $3, priority = $4,
         due_date = $5, due_at = $6, time_zone = $7, rrule = $8, updated_at = $9
       WHERE id = $10`,
      [input.title.trim(), input.description, input.projectId, input.priority, input.dueDate, input.dueAt, input.timeZone, input.rrule, nowUtc(), id],
    );
    notifyChange("tasks");
  },

  /**
   * Marks a task done or not done. Completing a repeating task creates the next one and returns its
   * due date; reopening it removes that next task again if it is still open.
   */
  async setCompleted(id: string, completed: boolean): Promise<{ nextDueDate: string | null }> {
    const db = await getDb();
    const now = nowUtc();
    await db.execute("UPDATE tasks SET completed_at = $1, updated_at = $2 WHERE id = $3", [completed ? now : null, now, id]);
    let nextDueDate: string | null = null;
    if (completed) {
      nextDueDate = await spawnNext(id);
    } else {
      await db.execute(
        "UPDATE tasks SET deleted_at = $1, updated_at = $2 WHERE spawned_from = $3 AND completed_at IS NULL AND deleted_at IS NULL",
        [now, now, id],
      );
    }
    notifyChange("tasks");
    return { nextDueDate };
  },

  async remove(id: string): Promise<void> {
    const db = await getDb();
    const now = nowUtc();
    await db.execute("UPDATE tasks SET deleted_at = $1, updated_at = $2 WHERE id = $3", [now, now, id]);
    notifyChange("tasks");
  },

  async restore(id: string): Promise<void> {
    const db = await getDb();
    await db.execute("UPDATE tasks SET deleted_at = NULL, updated_at = $1 WHERE id = $2", [nowUtc(), id]);
    notifyChange("tasks");
  },

  /** Makes the task's tags exactly `tagIds` (soft-deletes removed links, revives re-added ones). */
  async setTags(taskId: string, tagIds: string[]): Promise<void> {
    const db = await getDb();
    const now = nowUtc();
    const current = await db.select<{ tag_id: string; deleted_at: string | null }>(
      "SELECT tag_id, deleted_at FROM task_tags WHERE task_id = $1",
      [taskId],
    );
    const wanted = new Set(tagIds);
    for (const link of current) {
      const alive = link.deleted_at === null;
      if (alive && !wanted.has(link.tag_id)) {
        await db.execute("UPDATE task_tags SET deleted_at = $1, updated_at = $2 WHERE task_id = $3 AND tag_id = $4", [now, now, taskId, link.tag_id]);
      } else if (!alive && wanted.has(link.tag_id)) {
        await db.execute("UPDATE task_tags SET deleted_at = NULL, updated_at = $1 WHERE task_id = $2 AND tag_id = $3", [now, taskId, link.tag_id]);
      }
    }
    const known = new Set(current.map((l) => l.tag_id));
    for (const tagId of tagIds) {
      if (known.has(tagId)) continue;
      await db.execute(
        "INSERT INTO task_tags (id, task_id, tag_id, created_at, updated_at) VALUES ($1, $2, $3, $4, $5)",
        [newId(), taskId, tagId, now, now],
      );
    }
    await touch(taskId, now);
    notifyChange("tasks");
  },

  async search(query: string, limit = 20): Promise<Task[]> {
    const tasks = await this.list();
    return tasks.filter((t) => matchesQuery(query, t.title, t.description)).slice(0, limit);
  },

  async listChecklist(taskId: string): Promise<ChecklistItem[]> {
    const db = await getDb();
    const rows = await db.select<{ id: string; title: string; done: number }>(
      "SELECT id, title, done FROM checklist_items WHERE task_id = $1 AND deleted_at IS NULL ORDER BY sort_order",
      [taskId],
    );
    return rows.map((r) => ({ id: r.id, title: r.title, done: r.done === 1 }));
  },

  async addChecklistItem(taskId: string, title: string): Promise<ChecklistItem> {
    const db = await getDb();
    const id = newId();
    const now = nowUtc();
    const [{ next }] = await db.select<{ next: number }>(
      "SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM checklist_items WHERE task_id = $1",
      [taskId],
    );
    await db.execute(
      `INSERT INTO checklist_items (id, task_id, title, done, sort_order, created_at, updated_at)
       VALUES ($1, $2, $3, 0, $4, $5, $6)`,
      [id, taskId, title.trim(), next, now, now],
    );
    await touch(taskId, now);
    notifyChange("tasks");
    return { id, title: title.trim(), done: false };
  },

  async updateChecklistItem(id: string, patch: { title?: string; done?: boolean }): Promise<void> {
    const db = await getDb();
    const now = nowUtc();
    if (patch.title !== undefined) {
      await db.execute("UPDATE checklist_items SET title = $1, updated_at = $2 WHERE id = $3", [patch.title.trim(), now, id]);
    }
    if (patch.done !== undefined) {
      await db.execute("UPDATE checklist_items SET done = $1, updated_at = $2 WHERE id = $3", [patch.done ? 1 : 0, now, id]);
    }
    notifyChange("tasks");
  },

  async removeChecklistItem(id: string): Promise<void> {
    const db = await getDb();
    const now = nowUtc();
    await db.execute("UPDATE checklist_items SET deleted_at = $1, updated_at = $2 WHERE id = $3", [now, now, id]);
    notifyChange("tasks");
  },

  async restoreChecklistItem(id: string): Promise<void> {
    const db = await getDb();
    await db.execute("UPDATE checklist_items SET deleted_at = NULL, updated_at = $1 WHERE id = $2", [nowUtc(), id]);
    notifyChange("tasks");
  },
};
