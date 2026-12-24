import type { Priority, Task, TaskInput } from "../../data/tasksRepository";
import { buildRule, defaultRecurrence, formFromRule, occurrenceOnOrAfter, shiftRule, type RecurrenceForm } from "../../lib/recurrence";
import { daysBetween, fromInstant, todayDate, toInstant } from "../../lib/time";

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
  /** Board column of an open task, null for the first one. */
  statusId: string | null;
  completed: boolean;
  /** Used only when there is a due date. */
  recurrence: RecurrenceForm;
}

export interface TaskDraft {
  title?: string;
  projectId?: string | null;
  dueDate?: string;
  priority?: Priority;
  tagIds?: string[];
  statusId?: string;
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
    statusId: draft.statusId ?? null,
    completed: false,
    recurrence: defaultRecurrence(draft.dueDate ?? todayDate()),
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
    statusId: task.statusId,
    completed: task.completedAt !== null,
    recurrence: formFromRule(task.rrule, due?.date ?? task.dueDate ?? todayDate(timeZone)),
  };
}

/** The rule and due date to save. A repeating task is due on a date its rule gives. */
function repeatFromForm(f: TaskForm, original: Task | null, ruleTouched: boolean): { rrule: string | null; dueDate: string | null } {
  if (!f.dueDate) return { rrule: null, dueDate: null };
  const kept = !ruleTouched && original?.rrule && original.dueDate ? original : null;
  const rrule = kept ? shiftRule(kept.rrule!, daysBetween(kept.dueDate!, f.dueDate), f.dueDate) : buildRule(f.recurrence, f.dueDate);
  return { rrule, dueDate: (rrule && occurrenceOnOrAfter(rrule, f.dueDate, f.dueDate)) || f.dueDate };
}

/** `original` is the task being edited: its rule is kept as it is unless the user changed it. */
export function taskInputFromForm(f: TaskForm, timeZone: string, original: Task | null = null, ruleTouched = true): TaskInput {
  const { rrule, dueDate } = repeatFromForm(f, original, ruleTouched);
  return {
    title: f.title.trim(),
    description: f.description,
    projectId: f.projectId,
    priority: f.priority,
    dueDate,
    dueAt: dueDate && f.dueTime ? toInstant(dueDate, f.dueTime, timeZone) : null,
    timeZone,
    rrule,
    statusId: f.statusId,
  };
}
