import { memo } from "react";
import { CalendarClock, Flag, ListChecks, Repeat, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../components/toast/ToastProvider";
import { IconButton } from "../../components/ui/Button";
import { ColorDot } from "../../components/ui/ColorSwatches";
import type { ColorItem } from "../../data/colorListRepository";
import { tasksRepository, type Priority, type Task } from "../../data/tasksRepository";
import { formatDateString, formatInstantTime, relativeDayKey } from "../../lib/format";
import { addDays } from "../../lib/time";
import { useSettings } from "../../settings/SettingsProvider";
import { isOverdue } from "./taskFilters";
import { useCompleteTask } from "./useCompleteTask";

export const PRIORITY_COLORS: Record<Priority, string> = {
  0: "var(--color-ink-muted)",
  1: "var(--color-info)",
  2: "var(--color-section-today)",
  3: "var(--color-danger)",
};

interface TaskRowProps {
  task: Task;
  today: string;
  projects: Map<string, ColorItem>;
  tags: Map<string, ColorItem>;
  onOpen: (id: string) => void;
  /** Hide the project chip when the list is already one project. */
  hideProject?: boolean;
}

export const TaskRow = memo(function TaskRow({ task, today, projects, tags, onOpen, hideProject = false }: TaskRowProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const { settings } = useSettings();
  const completeTask = useCompleteTask();
  const done = task.completedAt !== null;
  const overdue = isOverdue(task, today);
  const project = task.projectId ? projects.get(task.projectId) : undefined;
  const taskTags = task.tagIds.map((id) => tags.get(id)).filter((tag): tag is ColorItem => tag !== undefined);

  let dueText = "";
  if (task.dueDate) {
    const rel = relativeDayKey(task.dueDate, today, addDays(today, 1), addDays(today, -1));
    dueText = rel ? t(`common.${rel}`) : formatDateString(task.dueDate, settings.dateFormat);
    if (task.dueAt) dueText += `, ${formatInstantTime(task.dueAt, settings.timeFormat)}`;
  }

  const remove = async () => {
    await tasksRepository.remove(task.id);
    toast.deleted(t("tasks.deleted"), () => tasksRepository.restore(task.id));
  };

  return (
    <li className="group flex items-start gap-3 rounded-control px-3 py-2.5 transition-[background-color] duration-150 ease-out hover:bg-surface-alt">
      <input
        type="checkbox"
        className="ui-checkbox mt-0.5"
        checked={done}
        aria-label={t("tasks.markDone", { title: task.title })}
        onChange={(e) => completeTask(task.id, e.target.checked)}
      />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onOpen(task.id)}
          className={`block max-w-full cursor-pointer truncate text-left font-bold ${done ? "text-ink-muted line-through" : ""}`}
        >
          {task.title}
        </button>
        {(dueText || (project && !hideProject) || taskTags.length > 0 || task.checklistTotal > 0) && (
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
            {dueText && (
              <span className={`inline-flex items-center gap-1 tabular-nums ${overdue ? "font-bold text-danger" : ""}`}>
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
            {project && !hideProject && (
              <span className="inline-flex max-w-full items-center gap-1.5">
                <ColorDot color={project.color} size={8} />
                <span className="truncate">{project.name}</span>
              </span>
            )}
            {task.checklistTotal > 0 && (
              <span className="inline-flex items-center gap-1 tabular-nums" aria-label={t("tasks.checklistProgress", { done: task.checklistDone, total: task.checklistTotal })}>
                <ListChecks size={14} strokeWidth={2.4} aria-hidden="true" />
                {task.checklistDone}/{task.checklistTotal}
              </span>
            )}
            {taskTags.map((tag) => (
              <span key={tag.id} className="ui-chip max-w-full px-2 py-0.5 text-xs">
                <ColorDot color={tag.color} size={7} />
                <span className="truncate">{tag.name}</span>
              </span>
            ))}
          </div>
        )}
      </div>
      {task.priority > 0 && (
        <span className="mt-0.5" title={t(`tasks.priorities.${task.priority}`)}>
          <Flag size={16} strokeWidth={2.6} aria-hidden="true" style={{ color: PRIORITY_COLORS[task.priority], fill: PRIORITY_COLORS[task.priority] }} />
          <span className="sr-only">{t("tasks.priority")}: {t(`tasks.priorities.${task.priority}`)}</span>
        </span>
      )}
      <IconButton
        icon={Trash2}
        size={16}
        label={t("tasks.deleteTask", { title: task.title })}
        onClick={remove}
        className="-my-1 opacity-0 transition-[opacity,background-color,color] duration-150 ease-out group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
      />
    </li>
  );
});
