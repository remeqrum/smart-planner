import { CalendarClock, Flag, ListChecks, Paperclip, Repeat } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ColorDot } from "../../components/ui/ColorSwatches";
import type { ColorItem } from "../../data/colorListRepository";
import type { Priority, Task } from "../../data/tasksRepository";
import { formatDateString, formatDayMonth, formatInstantTime, relativeDayKey } from "../../lib/format";
import { addDays } from "../../lib/time";
import { useSettings } from "../../settings/SettingsProvider";
import { isOverdue } from "./taskFilters";

export const PRIORITY_COLORS: Record<Priority, string> = {
  0: "var(--color-ink-muted)",
  1: "var(--color-info)",
  2: "var(--color-section-today)",
  3: "var(--color-danger)",
};

/** On the calendar sheet red means only what is late or urgent. */
const PLAIN_PRIORITY_COLORS: Record<Priority, string> = {
  0: "var(--color-ink-muted)",
  1: "var(--color-ink-muted)",
  2: "var(--color-ink)",
  3: "var(--color-danger)",
};

interface TaskMetaProps {
  task: Task;
  today: string;
  projects: Map<string, ColorItem>;
  tags: Map<string, ColorItem>;
  hideProject?: boolean;
}

/** Small line under a task title: due date, project, subtasks, files and tags. Empty when there is nothing to show. */
export function TaskMeta({ task, today, projects, tags, hideProject = false }: TaskMetaProps) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const overdue = isOverdue(task, today);
  const project = !hideProject && task.projectId ? projects.get(task.projectId) : undefined;
  const taskTags = task.tagIds.map((id) => tags.get(id)).filter((tag): tag is ColorItem => tag !== undefined);

  let dueText = "";
  if (task.dueDate) {
    const rel = relativeDayKey(task.dueDate, today, addDays(today, 1), addDays(today, -1));
    dueText = rel ? t(`common.${rel}`) : formatDateString(task.dueDate, settings.dateFormat);
    if (task.dueAt) dueText += `, ${formatInstantTime(task.dueAt, settings.timeFormat)}`;
  }

  if (!dueText && !project && taskTags.length === 0 && task.checklistTotal === 0 && task.attachments === 0) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
      {dueText && (
        <span className={`inline-flex items-center gap-1 tabular-nums ${overdue ? "font-semibold text-danger" : ""}`}>
          <CalendarClock size={14} strokeWidth={2.4} aria-hidden="true" />
          {overdue && <span className="sr-only">{t("tasks.overdue")}: </span>}
          {dueText}
          {task.rrule && (
            <>
              <Repeat size={13} strokeWidth={2.4} aria-hidden="true" />
              <span className="sr-only">, {t("tasks.repeats")}</span>
            </>
          )}
        </span>
      )}
      {project && (
        <span className="inline-flex max-w-full items-center gap-1.5">
          <ColorDot color={project.color} size={8} />
          <span className="truncate">{project.name}</span>
        </span>
      )}
      {task.checklistTotal > 0 && (
        <span className="inline-flex items-center gap-1 tabular-nums">
          <ListChecks size={14} strokeWidth={2.4} aria-hidden="true" />
          <span className="sr-only">{t("tasks.checklistProgress", { done: task.checklistDone, total: task.checklistTotal })}</span>
          <span aria-hidden="true">
            {task.checklistDone}/{task.checklistTotal}
          </span>
        </span>
      )}
      {task.attachments > 0 && (
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Paperclip size={14} strokeWidth={2.4} aria-hidden="true" />
          <span className="sr-only">{t("attachments.title")}: </span>
          {task.attachments}
        </span>
      )}
      {taskTags.map((tag) => (
        <span key={tag.id} className="ui-chip max-w-full px-2 py-0.5 text-xs">
          <ColorDot color={tag.color} size={7} />
          <span className="truncate">{tag.name}</span>
        </span>
      ))}
    </div>
  );
}

/** The same details as one line of words. Only a date that has passed is named, unless `showDate` asks for all. */
export function PlainTaskMeta({ task, today, projects, tags, hideProject = false, showDate = false }: TaskMetaProps & { showDate?: boolean }) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const time = task.dueAt ? formatInstantTime(task.dueAt, settings.timeFormat) : "";
  const named = task.dueDate !== null && (showDate || task.dueDate < today);
  const rel = named && showDate ? relativeDayKey(task.dueDate!, today, addDays(today, 1), addDays(today, -1)) : null;
  const due = named ? [rel ? t(`common.${rel}`) : formatDayMonth(task.dueDate!, today, settings.language), time].filter(Boolean).join(", ") : time && t("today.until", { time });
  const rest = [
    !hideProject && task.projectId && projects.get(task.projectId)?.name,
    ...task.tagIds.map((id) => tags.get(id)?.name),
    task.rrule && t("tasks.repeats"),
    task.checklistTotal > 0 && t("tasks.checklistProgress", { done: task.checklistDone, total: task.checklistTotal }),
    task.attachments > 0 && `${t("attachments.title")}: ${task.attachments}`,
  ].filter(Boolean);
  if (!due && rest.length === 0) return null;
  return (
    <p className="text-sm text-ink-muted">
      {due && <span className={isOverdue(task, today) ? "font-semibold text-danger" : ""}>{due}</span>}
      {due && rest.length > 0 && ", "}
      {rest.join(", ")}
    </p>
  );
}

export function PriorityFlag({ priority, plain = false }: { priority: Priority; plain?: boolean }) {
  const { t } = useTranslation();
  if (priority === 0) return null;
  const color = (plain ? PLAIN_PRIORITY_COLORS : PRIORITY_COLORS)[priority];
  return (
    <span className="mt-0.5 shrink-0" title={t(`tasks.priorities.${priority}`)}>
      <Flag size={16} strokeWidth={2.6} aria-hidden="true" style={{ color, fill: color }} />
      <span className="sr-only">
        {t("tasks.priority")}: {t(`tasks.priorities.${priority}`)}
      </span>
    </span>
  );
}
