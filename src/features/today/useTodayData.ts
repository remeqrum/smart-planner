import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { dayLabelsRepository, type DayLabel } from "../../data/dayLabelsRepository";
import { occurrenceKey } from "../../data/eventSeries";
import { eventsRepository, type EventOccurrence } from "../../data/eventsRepository";
import { tasksRepository, type Task } from "../../data/tasksRepository";
import { timeBlocksRepository, type TaskBlock } from "../../data/timeBlocksRepository";
import { useEventCategories, usePlannedWorkouts, useProjects, useQuery, useTags } from "../../data/useQuery";
import { dayBounds, fromInstant } from "../../lib/time";
import { useSettings } from "../../settings/SettingsProvider";
import { isOverdue, sortTasks } from "../tasks/taskFilters";

const NO_EVENTS: EventOccurrence[] = [];
const NO_LABELS: DayLabel[] = [];
const NO_BLOCKS: TaskBlock[] = [];
const NO_TASKS: Task[] = [];

export type ScheduleEntry = { key: string; at: string } & ({ event: EventOccurrence; block: null } | { event: null; block: TaskBlock });

/** Everything both looks of the "Today" screen show. */
export function useTodayData(today: string) {
  const { t } = useTranslation();
  const { settings } = useSettings();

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
  const categories = useEventCategories();
  const projects = useProjects();
  const tags = useTags();
  const workouts = usePlannedWorkouts();

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const tagMap = useMemo(() => new Map(tags.map((g) => [g.id, g])), [tags]);
  /** Planned workouts by the event that holds them. */
  const workoutMap = useMemo(() => new Map(workouts.map((w) => [w.eventId, w])), [workouts]);

  // Due today or overdue and still open, plus what was due today and is already done.
  const tasks = useMemo(() => {
    const relevant = allTasks.filter(
      (task) =>
        task.dueDate !== null &&
        (task.completedAt === null ? task.dueDate <= today : task.dueDate === today && fromInstant(task.completedAt).date === today),
    );
    return sortTasks(relevant, "due", settings.language).sort((a, b) => Number(a.completedAt !== null) - Number(b.completedAt !== null));
  }, [allTasks, today, settings.language]);

  // Events and planned time together: all-day events first, then by start.
  const schedule = useMemo(() => {
    const entries: ScheduleEntry[] = [
      ...events.map((event) => ({ key: occurrenceKey(event), at: event.allDay ? "" : event.start, event, block: null })),
      ...blocks.map((block) => ({ key: block.id, at: block.start, event: null, block })),
    ];
    return entries.sort((a, b) => (a.at === "" || b.at === "" ? a.at.length - b.at.length : Date.parse(a.at) - Date.parse(b.at)));
  }, [events, blocks]);

  const open = tasks.filter((task) => task.completedAt === null);
  const overdue = open.filter((task) => isOverdue(task, today)).length;
  const dueToday = open.length - overdue;
  const loaded = events !== NO_EVENTS && allTasks !== NO_TASKS;
  const parts = [
    events.length > 0 && t("today.eventsCount", { count: events.length }),
    dueToday > 0 && t("today.tasksCount", { count: dueToday }),
    overdue > 0 && t("today.overdueCount", { count: overdue }),
  ].filter(Boolean);
  /** A no-break space until loaded, so nothing jumps. */
  const summary = loaded ? parts.join(", ") || t("today.nothingPlanned") : "\u00a0";

  return { labels, tasks, schedule, summary, categoryMap, projectMap, tagMap, workoutMap };
}
