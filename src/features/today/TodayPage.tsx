import { useMemo } from "react";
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
import { useEventCategories, useProjects, useQuery, useTags } from "../../data/useQuery";
import { formatDate, formatInstantTime, formatLongDay } from "../../lib/format";
import { dateToJs, dayBounds, fromInstant } from "../../lib/time";
import { useToday } from "../../lib/useToday";
import { useSettings } from "../../settings/SettingsProvider";
import { colorsFor } from "../calendar/calendarMapping";
import { TaskRow } from "../tasks/TaskRow";
import { sortTasks } from "../tasks/taskFilters";

const NUTRIENTS = [
  { key: "calories", color: "var(--color-section-today)" },
  { key: "protein", color: "var(--color-section-health)" },
  { key: "water", color: "var(--color-section-calendar)" },
] as const;

const NO_EVENTS: EventOccurrence[] = [];
const NO_LABELS: DayLabel[] = [];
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
  const labels = useQuery(() => dayLabelsRepository.listInRange(today, today), NO_LABELS, ["dayLabels"], today);
  const allTasks = useQuery(() => tasksRepository.list(), NO_TASKS, ["tasks", "projects", "tags"]);
  const categories = useEventCategories();
  const projects = useProjects();
  const tags = useTags();

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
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

  const eventTime = (e: EventOccurrence) => {
    if (e.allDay) return t("calendar.allDay");
    const start = fromInstant(e.start).date < today ? "…" : formatInstantTime(e.start, settings.timeFormat);
    const end = fromInstant(e.end).date > today ? "…" : formatInstantTime(e.end, settings.timeFormat);
    return `${start} - ${end}`;
  };

  return (
    <>
      <PageHeader title={formatLongDay(now, settings.language)} subtitle={formatDate(now, settings.dateFormat)} />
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
          {events.length === 0 ? (
            <EmptyState text={t("today.eventsEmpty")} />
          ) : (
            <ul className="grid gap-1">
              {events.map((e) => (
                <li key={occurrenceKey(e)}>
                  <button
                    type="button"
                    onClick={() => editors.openEvent(e.id, e.occurrenceDate)}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-control px-3 py-2 text-left transition-[background-color] duration-150 ease-out hover:bg-surface-alt"
                  >
                    <span aria-hidden="true" className="h-8 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: colorsFor(e.categoryId, categoryMap).color }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{e.title}</span>
                      <span className="block text-xs text-ink-muted tabular-nums">
                        {eventTime(e)}
                        {e.location && ` · ${e.location}`}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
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
            <ul className="-mx-3 grid">
              {tasks.map((task) => (
                <TaskRow key={task.id} task={task} today={today} projects={projectMap} tags={tagMap} onOpen={editors.openTask} />
              ))}
            </ul>
          )}
        </Card>
        <Card title={t("today.habits")} icon={Repeat} color="var(--color-section-habits)">
          <EmptyState text={t("today.habitsEmpty")} />
        </Card>
        <Card title={t("today.workout")} icon={Dumbbell} color="var(--color-section-health)">
          <EmptyState text={t("today.workoutEmpty")} />
        </Card>
        <Card title={t("today.nutrition")} icon={Salad} color="var(--color-section-today)" className="xl:col-span-2">
          <div className="mb-4 grid gap-2.5">
            {NUTRIENTS.map((n) => (
              <div key={n.key} className="grid grid-cols-[110px_1fr] items-center gap-3 text-sm">
                <span className="font-bold">{t(`today.${n.key}`)}</span>
                <div className="h-2.5 overflow-hidden rounded-full bg-line-soft">
                  <div className="h-full w-0 rounded-full" style={{ backgroundColor: n.color }} />
                </div>
              </div>
            ))}
          </div>
          <EmptyState text={t("today.nutritionEmpty")} />
        </Card>
      </div>
    </>
  );
}
