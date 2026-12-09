import type { Priority, Task, TaskInput } from "../../data/tasksRepository";
import { fromInstant, toInstant } from "../../lib/time";

export interface TaskForm {
  title: string;
  description: string;
  projectId: string | null;
  priority: Priority;
  /** YYYY-MM-DD or "" for no deadline. */
  dueDate: string;
  /** HH:MM or "" for a date-only deadline. */
  dueTime: string;
  tagIds: string[];
  completed: boolean;
}

export interface TaskDraft {
  title?: string;
  projectId?: string | null;
  dueDate?: string;
  priority?: Priority;
  tagIds?: string[];
}

export function formFromDraft(draft: TaskDraft = {}): TaskForm {
  return {
    title: draft.title ?? "",
    description: "",
    projectId: draft.projectId ?? null,
    priority: draft.priority ?? 0,
    dueDate: draft.dueDate ?? "",
    dueTime: "",
    tagIds: draft.tagIds ?? [],
    completed: false,
  };
}

export function formFromTask(task: Task, timeZone: string): TaskForm {
  const due = task.dueAt ? fromInstant(task.dueAt, timeZone) : null;
  return {
    title: task.title,
    description: task.description,
    projectId: task.projectId,
    priority: task.priority,
    dueDate: due?.date ?? task.dueDate ?? "",
    dueTime: due?.time ?? "",
    tagIds: task.tagIds,
    completed: task.completedAt !== null,
  };
}

export function taskInputFromForm(f: TaskForm, timeZone: string): TaskInput {
  const dueDate = f.dueDate || null;
  return {
    title: f.title.trim(),
    description: f.description,
    projectId: f.projectId,
    priority: f.priority,
    dueDate,
    dueAt: dueDate && f.dueTime ? toInstant(dueDate, f.dueTime, timeZone) : null,
    timeZone,
  };
}
