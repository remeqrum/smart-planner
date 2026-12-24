import { Fragment, type ReactNode } from "react";
import { Dumbbell, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../app/editors";
import { Button, IconButton } from "../../components/ui/Button";
import type { ColorItem } from "../../data/colorListRepository";
import { programsRepository } from "../../data/programsRepository";
import { useExercises, useQuery, useSessions } from "../../data/useQuery";
import { formatInstantTime, formatTime } from "../../lib/format";
import { dayBounds } from "../../lib/time";
import { useNow } from "../../lib/useNow";
import { workoutStatus, type PlannedWorkout, type WorkoutTemplate } from "../../lib/workouts";
import { useSettings } from "../../settings/SettingsProvider";
import { StatusChip } from "../health/workouts/StatusChip";
import { useCompleteTask } from "../tasks/useCompleteTask";
import type { ScheduleEntry } from "./useTodayData";

const NO_TEMPLATES: WorkoutTemplate[] = [];

interface DayScheduleProps {
  today: string;
  schedule: ScheduleEntry[];
  categories: Map<string, ColorItem>;
  workouts: Map<string, PlannedWorkout>;
}

/** Events, time for tasks and workouts by the hour, with a line at the current time. */
export function DaySchedule({ today, schedule, categories, workouts }: DayScheduleProps) {
  const { t } = useTranslation();
  const { timeFormat } = useSettings().settings;
  const editors = useEditors();
  const completeTask = useCompleteTask();
  const now = useNow();
  const { byId } = useExercises();
  // Workouts logged without a plan are not in the calendar.
  const free = useSessions().filter((s) => s.date === today && s.plannedId === null);

  const templateIds = schedule.flatMap(({ event }) => (event && workouts.get(event.id)?.templateId) || []);
  const templates = useQuery(
    async () => (await Promise.all(templateIds.map((id) => programsRepository.getTemplate(id)))).flatMap((x) => x ?? []),
    NO_TEMPLATES,
    ["programs"],
    templateIds.join(),
  );
  const exercisesOf = (w: PlannedWorkout) =>
    templates.find((x) => x.id === w.templateId)?.exercises.flatMap((e) => byId.get(e.exerciseId)?.name ?? []).join(", ") ?? "";

  const day = dayBounds(today);
  const startOf = (start: string) => (Date.parse(start) < Date.parse(day.start) ? "…" : formatInstantTime(start, timeFormat));
  const endOf = (end: string) => (Date.parse(end) > Date.parse(day.end) ? "" : t("today.until", { time: formatInstantTime(end, timeFormat) }));

  const firstAhead = schedule.findIndex((e) => e.at !== "" && Date.parse(e.at) > now);
  const nowAt = firstAhead === -1 ? schedule.length : firstAhead;
  const nowLine = (
    <li className="ui-figure flex items-center border-b-2 border-danger py-1.5 text-[21px] text-danger">{t("today.now", { time: formatTime(new Date(now), timeFormat) })}</li>
  );

  return (
    <section>
      <div className="ui-sheet-rule flex min-h-10 items-center justify-between pb-1.5">
        <h2 className="ui-sheet-title">{t("today.schedule")}</h2>
        <span className="-mr-1.5 flex">
          <IconButton icon={Dumbbell} label={t("today.planWorkout")} onClick={() => editors.planWorkout({ date: today })} />
          <IconButton icon={Plus} label={t("calendar.newEvent")} onClick={() => editors.newEvent()} />
        </span>
      </div>
      {schedule.length + free.length === 0 && <p className="py-3 text-ink-muted">{t("today.eventsEmpty")}</p>}
      <ul>
        {schedule.map(({ key, event, block }, i) => {
          const workout = event && workouts.get(event.id);
          const category = event?.categoryId ? categories.get(event.categoryId)?.name : undefined;
          return (
            <Fragment key={key}>
              {i === nowAt && nowLine}
              {event ? (
                <Row
                  time={event.allDay ? "" : startOf(event.start)}
                  title={event.title}
                  details={[
                    event.allDay ? t("calendar.allDay") : endOf(event.end),
                    workout ? t(`workouts.locations.${workout.location}`) : event.location,
                    category,
                  ]}
                  more={workout ? exercisesOf(workout) : ""}
                  past={!event.allDay && Date.parse(event.end) <= now}
                  onOpen={() => editors.openEvent(event.id, event.occurrenceDate)}
                  action={
                    workout &&
                    (workout.sessionId ? (
                      <StatusChip status={workoutStatus(workout, today)} />
                    ) : (
                      <Button size="sm" onClick={() => editors.logWorkout({ plannedId: workout.id })}>
                        {t("workouts.log")}
                      </Button>
                    ))
                  }
                />
              ) : (
                <Row
                  time={startOf(block.start)}
                  title={block.title}
                  details={[endOf(block.end), t("today.timeForTask")]}
                  past={block.done || Date.parse(block.end) <= now}
                  onOpen={() => editors.openTask(block.taskId)}
                  action={
                    <input
                      type="checkbox"
                      className="ui-checkbox mt-0.5"
                      checked={block.done}
                      aria-label={t("tasks.markDone", { title: block.title })}
                      onChange={(e) => completeTask(block.taskId, e.target.checked)}
                    />
                  }
                />
              )}
            </Fragment>
          );
        })}
        {schedule.length > 0 && nowAt === schedule.length && nowLine}
        {free.map((s) => (
          <Row
            key={s.id}
            time=""
            title={s.title}
            details={[t("today.withoutTime"), t(`workouts.locations.${s.location}`)]}
            onOpen={() => editors.openSession(s.id)}
            action={<StatusChip status="done" />}
          />
        ))}
      </ul>
    </section>
  );
}

interface RowProps {
  /** Empty for what has no hour. */
  time: string;
  title: string;
  details: (string | undefined)[];
  more?: string;
  past?: boolean;
  onOpen: () => void;
  action?: ReactNode;
}

function Row({ time, title, details, more, past = false, onOpen, action }: RowProps) {
  const { timeFormat } = useSettings().settings;
  // "9:00 AM": the figures are what the eye looks for.
  const [clock, suffix] = time.split(" ");
  return (
    <li className={`ui-sheet-row flex items-start gap-3 ${past ? "text-ink-muted" : ""}`}>
      <button type="button" onClick={onOpen} className="group flex min-w-0 flex-1 cursor-pointer items-start py-3 text-left">
        <span className={`ui-figure shrink-0 pt-px text-[32px]/[24px] whitespace-nowrap tabular-nums ${timeFormat === "12h" ? "w-26" : "w-19.5"} ${past ? "font-medium!" : ""}`}>
          {clock}
          {suffix && <span className="ml-1 text-lg">{suffix}</span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px]/[22px] font-semibold wrap-anywhere underline-offset-3 group-hover:underline">{title}</span>
          <span className="block text-sm text-ink-muted">{details.filter(Boolean).join(", ")}</span>
          {more && <span className="line-clamp-2 text-sm text-ink-muted">{more}</span>}
        </span>
      </button>
      {action && <span className="shrink-0 py-3">{action}</span>}
    </li>
  );
}
