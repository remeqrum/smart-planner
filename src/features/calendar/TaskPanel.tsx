import { useEffect, useMemo, useRef, useState } from "react";
import { Draggable } from "@fullcalendar/react/interaction";
import { CalendarCheck, CalendarPlus, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../app/editors";
import { IconButton } from "../../components/ui/Button";
import { ColorDot } from "../../components/ui/ColorSwatches";
import { EmptyState } from "../../components/ui/EmptyState";
import { Select } from "../../components/ui/fields";
import type { ColorItem } from "../../data/colorListRepository";
import type { Task } from "../../data/tasksRepository";
import { timeBlocksRepository } from "../../data/timeBlocksRepository";
import { useQuery } from "../../data/useQuery";
import { formatDateString, relativeDayKey } from "../../lib/format";
import { addDays, nowInstant } from "../../lib/time";
import { useToday } from "../../lib/useToday";
import { useSettings } from "../../settings/SettingsProvider";
import { DEFAULT_BLOCK_MINUTES } from "../tasks/blockForm";
import { isOverdue, sortTasks } from "../tasks/taskFilters";

interface TaskPanelProps {
  tasks: Task[];
  projects: ColorItem[];
  /** Plans a task without dragging. */
  onSchedule: (task: Task) => void;
}

const NO_IDS: string[] = [];
const INBOX = "inbox";
let lastProject = "";

/** Open tasks next to the calendar. Dragging one onto the grid makes a time block (see onReceive in CalendarPage). */
export function TaskPanel({ tasks, projects, onSchedule }: TaskPanelProps) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const editors = useEditors();
  const today = useToday();
  const list = useRef<HTMLUListElement>(null);
  const [project, setProjectState] = useState(lastProject);
  const planned = useQuery(() => timeBlocksRepository.plannedTaskIds(nowInstant()), NO_IDS, ["timeBlocks"]);
  const plannedIds = useMemo(() => new Set(planned), [planned]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const selected = project === INBOX || projectMap.has(project) ? project : "";

  const visible = useMemo(() => {
    const open = tasks.filter((task) => task.completedAt === null && (selected === "" || (selected === INBOX ? task.projectId === null : task.projectId === selected)));
    return sortTasks(open, "due", settings.language);
  }, [tasks, selected, settings.language]);

  useEffect(() => {
    if (!list.current) return;
    const draggable = new Draggable(list.current, {
      itemSelector: "[data-task-id]",
      eventData: (el) => ({ title: el.dataset.title, duration: { minutes: DEFAULT_BLOCK_MINUTES }, extendedProps: { taskId: el.dataset.taskId } }),
    });
    return () => draggable.destroy();
  }, []);

  return (
    <aside aria-label={t("calendar.taskPanel")} className="ui-card flex w-60 shrink-0 flex-col p-3">
      <div className="ui-card-head mb-2 flex items-center justify-between gap-2 pl-1">
        <h2 className="ui-heading text-base">{t("nav.tasks")}</h2>
        <IconButton
          icon={Plus}
          label={t("tasks.newTask")}
          onClick={() => editors.newTask({ projectId: projectMap.has(selected) ? selected : null })}
        />
      </div>
      <Select
        aria-label={t("tasks.project")}
        value={selected}
        onChange={(e) => setProjectState((lastProject = e.target.value))}
        className="mb-2 w-full text-sm"
      >
        <option value="">{t("tasks.allTasks")}</option>
        <option value={INBOX}>{t("tasks.inbox")}</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </Select>
      <p className="mb-2 px-1 text-xs text-ink-muted">{t("calendar.taskPanelHint")}</p>
      <ul ref={list} className="ui-rows relative -mx-1 grid min-h-0 grid-cols-1 flex-1 content-start gap-1 overflow-y-auto px-1">
        {visible.map((task) => {
          const color = task.projectId ? projectMap.get(task.projectId)?.color : undefined;
          const rel = task.dueDate && relativeDayKey(task.dueDate, today, addDays(today, 1), addDays(today, -1));
          return (
            <li key={task.id} data-task-id={task.id} data-title={task.title} className="ui-task-chip group flex cursor-grab items-start gap-2 px-2.5 py-2 text-sm">
              <span className="mt-1.5">
                <ColorDot color={color ?? "var(--color-ink-muted)"} size={8} />
              </span>
              <span className="min-w-0 flex-1">
                <button type="button" onClick={() => editors.openTask(task.id)} className="line-clamp-2 w-full cursor-pointer text-left font-medium break-words">
                  {task.title}
                </button>
                <span className="flex flex-wrap gap-x-2 text-xs text-ink-muted tabular-nums">
                  {task.dueDate && (
                    <span className={isOverdue(task, today) ? "font-semibold text-danger" : ""}>
                      <span className="sr-only">{t(isOverdue(task, today) ? "tasks.overdue" : "tasks.due")}: </span>
                      {rel ? t(`common.${rel}`) : formatDateString(task.dueDate, settings.dateFormat)}
                    </span>
                  )}
                  {plannedIds.has(task.id) && (
                    <span className="inline-flex items-center gap-1">
                      <CalendarCheck size={13} strokeWidth={2.4} aria-hidden="true" />
                      {t("blocks.planned")}
                    </span>
                  )}
                </span>
              </span>
              <IconButton
                icon={CalendarPlus}
                size={16}
                label={t("blocks.schedule", { title: task.title })}
                onClick={() => onSchedule(task)}
                className="-mt-1 -mr-1.5 opacity-0 transition-[opacity,background-color,color] duration-150 ease-out group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
              />
            </li>
          );
        })}
      </ul>
      {visible.length === 0 && <EmptyState text={t("calendar.taskPanelEmpty")} />}
    </aside>
  );
}
