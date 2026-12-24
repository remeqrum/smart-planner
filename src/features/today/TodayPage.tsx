import { useMemo, type ReactNode } from "react";
import { CalendarDays, Dumbbell, ListChecks, Plus, Repeat, Salad } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../app/editors";
import { Card } from "../../components/ui/Card";
import { IconButton } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { ColorDot } from "../../components/ui/ColorSwatches";
import { dayLabelsRepository, type DayLabel } from "../../data/dayLabelsRepository";
import { occurrenceKey } from "../../data/eventSeries";
import { eventsRepository, type EventOccurrence } from "../../data/eventsRepository";
import { tasksRepository, type Task } from "../../data/tasksRepository";
import { timeBlocksRepository, type TaskBlock } from "../../data/timeBlocksRepository";
import { useEventCategories, usePlannedWorkouts, useProjects, useQuery, useTags } from "../../data/useQuery";
import { formatInstantTime, formatLongDay } from "../../lib/format";
import { dateToJs, dayBounds, fromInstant } from "../../lib/time";
import { useToday } from "../../lib/useToday";
import { useSettings } from "../../settings/SettingsProvider";
import { colorsFor } from "../calendar/calendarMapping";
import { TodayHabits } from "../habits/TodayHabits";
import { TodayNutrition } from "../health/nutrition/TodayNutrition";
import { TodayWorkout } from "../health/workouts/TodayWorkout";
import { TaskRow } from "../tasks/TaskRow";
import { isOverdue, sortTasks } from "../tasks/taskFilters";
import { useCompleteTask } from "../tasks/useCompleteTask";

const NO_EVENTS: EventOccurrence[] = [];
const NO_LABELS: DayLabel[] = [];
const NO_BLOCKS: TaskBlock[] = [];
const NO_TASKS: Task[] = [];

export function TodayPage() {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const editors = useEditors();
  const today = useToday();
  const now = dateToJs(today);

  const events = useQuery(
    () => {
      const { start, end } = dayBounds(today);
      return eventsRepository.listInRange({ startInstant: start, endInstant: end, startDate: today, endDate: today });
    },
    NO_EVENTS,
    ["events"],
    today,
  );
  const blocks = useQuery(
    () => {
      const { start, end } = dayBounds(today);
      return timeBlocksRepository.listInRange(start, end);
    },
    NO_BLOCKS,
    ["timeBlocks", "tasks"],
    today,
  );
  const labels = useQuery(() => dayLabelsRepository.listInRange(today, today), NO_LABELS, ["dayLabels"], today);
  const allTasks = useQuery(() => tasksRepository.list(), NO_TASKS, ["tasks", "projects", "tags"]);
  const completeTask = useCompleteTask();
  const categories = useEventCategories();
  const projects = useProjects();
  const tags = useTags();
  const workouts = usePlannedWorkouts();

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const workoutEvents = useMemo(() => new Set(workouts.map((w) => w.eventId)), [workouts]);
  const tagMap = useMemo(() => new Map(tags.map((g) => [g.id, g])), [tags]);

  // Due today or overdue and still open, plus what was due today and is already done.
  const tasks = useMemo(() => {
    const relevant = allTasks.filter(
      (task) =>
        task.dueDate !== null &&
        (task.completedAt === null ? task.dueDate <= today : task.dueDate === today && fromInstant(task.completedAt).date === today),
    );
    return sortTasks(relevant, "due", settings.language).sort((a, b) => Number(a.completedAt !== null) - Number(b.completedAt !== null));
  }, [allTasks, today, settings.language]);

  const timeRange = (e: { start: string; end: string }) => {
    const day = dayBounds(today);
    const start = Date.parse(e.start) < Date.parse(day.start) ? "…" : formatInstantTime(e.start, settings.timeFormat);
    const end = Date.parse(e.end) > Date.parse(day.end) ? "…" : formatInstantTime(e.end, settings.timeFormat);
    return `${start} - ${end}`;
  };

  // Events and planned time together: all-day events first, then by start.
  const schedule = useMemo(() => {
    const entries = [
      ...events.map((event) => ({ key: occurrenceKey(event), at: event.allDay ? "" : event.start, event, block: null })),
      ...blocks.map((block) => ({ key: block.id, at: block.start, event: null, block })),
    ];
    return entries.sort((a, b) => (a.at === "" || b.at === "" ? a.at.length - b.at.length : Date.parse(a.at) - Date.parse(b.at)));
  }, [events, blocks]);

  const open = tasks.filter((task) => task.completedAt === null);
  const overdue = open.filter((task) => isOverdue(task, today)).length;
  const dueToday = open.length - overdue;
  const loaded = events !== NO_EVENTS && allTasks !== NO_TASKS;
  const summary = [
    events.length > 0 && t("today.eventsCount", { count: events.length }),
    dueToday > 0 && t("today.tasksCount", { count: dueToday }),
    overdue > 0 && t("today.overdueCount", { count: overdue }),
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <>
      <PageHeader title={formatLongDay(now, settings.language)} subtitle={loaded ? summary || t("today.nothingPlanned") : "\u00a0"} />
      {labels.length > 0 && (
        <ul aria-label={t("dayLabels.today")} className="-mt-3 mb-6 flex flex-wrap gap-2">
          {labels.map((label) => (
            <li key={label.id} className="ui-chip max-w-full px-3 py-1 text-sm">
              <ColorDot color={label.color} />
              <span className="truncate">{label.name}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card
          title={t("today.events")}
          icon={CalendarDays}
          color="var(--color-section-calendar)"
          action={<IconButton icon={Plus} label={t("calendar.newEvent")} onClick={() => editors.newEvent()} />}
        >
          {schedule.length === 0 ? (
            <EmptyState text={t("today.eventsEmpty")} />
          ) : (
            <ul className="grid grid-cols-1 gap-1">
              {schedule.map(({ key, event, block }) =>
                event ? (
                  <ScheduleRow
                    key={key}
                    title={event.title}
                    details={`${event.allDay ? t("calendar.allDay") : timeRange(event)}${event.location ? ` · ${event.location}` : ""}`}
                    marker={<span aria-hidden="true" className="h-8 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: workoutEvents.has(event.id) ? "var(--color-section-health)" : colorsFor(event.categoryId, categoryMap).color }} />}
                    onOpen={() => editors.openEvent(event.id, event.occurrenceDate)}
                  />
                ) : (
                  <ScheduleRow
                    key={key}
                    title={block.title}
                    details={`${timeRange(block)} · ${t("blocks.block")}`}
                    done={block.done}
                    marker={
                      <input
                        type="checkbox"
                        className="ui-checkbox"
                        checked={block.done}
                        aria-label={t("tasks.markDone", { title: block.title })}
                        onChange={(e) => completeTask(block.taskId, e.target.checked)}
                      />
                    }
                    onOpen={() => editors.openTask(block.taskId)}
                  />
                ),
              )}
            </ul>
          )}
        </Card>
        <Card
          title={t("today.tasks")}
          icon={ListChecks}
          color="var(--color-section-tasks)"
          action={<IconButton icon={Plus} label={t("tasks.newTask")} onClick={() => editors.newTask({ dueDate: today })} />}
        >
          {tasks.length === 0 ? (
            <EmptyState text={t("today.tasksEmpty")} />
          ) : (
            <ul className="-mx-3 grid grid-cols-1">
              {tasks.map((task) => (
                <TaskRow key={task.id} task={task} today={today} projects={projectMap} tags={tagMap} onOpen={editors.openTask} />
              ))}
            </ul>
          )}
        </Card>
        <Card title={t("today.habits")} icon={Repeat} color="var(--color-section-habits)">
          <TodayHabits today={today} />
        </Card>
        <Card
          title={t("today.workout")}
          icon={Dumbbell}
          color="var(--color-section-health)"
          action={<IconButton icon={Plus} label={t("workouts.planWorkout")} onClick={() => editors.planWorkout({ date: today })} />}
        >
          <TodayWorkout today={today} />
        </Card>
        <Card
          title={t("today.nutrition")}
          icon={Salad}
          color="var(--color-section-health)"
          className="xl:col-span-2"
          action={<IconButton icon={Plus} label={t("nutrition.addFood")} onClick={() => editors.logFood()} />}
        >
          <TodayNutrition today={today} />
        </Card>
      </div>
    </>
  );
}

interface ScheduleRowProps {
  title: string;
  details: string;
  /** Color bar of an event or checkbox of a time block. */
  marker: ReactNode;
  done?: boolean;
  onOpen: () => void;
}

function ScheduleRow({ title, details, marker, done = false, onOpen }: ScheduleRowProps) {
  return (
    <li className="flex items-center gap-3 rounded-control pl-3 transition-[background-color] duration-150 ease-out hover:bg-surface-alt">
      <span className="grid w-5 shrink-0 place-items-center">{marker}</span>
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 cursor-pointer rounded-control py-2 pr-3 text-left">
        <span className={`block truncate font-medium ${done ? "text-ink-muted line-through" : ""}`}>{title}</span>
        <span className="block text-xs text-ink-muted tabular-nums">{details}</span>
      </button>
    </li>
  );
}
