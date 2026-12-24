import { useMemo, useState } from "react";
import { ChartColumn, ChevronLeft, ChevronRight, Clock, Dumbbell, FolderKanban, Repeat, Salad, Tags } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, IconButton } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import type { ColorItem } from "../../data/colorListRepository";
import { eventsRepository, type EventOccurrence } from "../../data/eventsRepository";
import { tasksRepository, type Task } from "../../data/tasksRepository";
import { timeBlocksRepository, type TaskBlock } from "../../data/timeBlocksRepository";
import { useEventCategories, useExercises, useHabits, usePlannedWorkouts, useProjects, useQuery, useSessions, useTags, useTargets } from "../../data/useQuery";
import { formatDateString } from "../../lib/format";
import { habitRate, habitStats } from "../../lib/habitStats";
import { finishedSpan, periodNutrition } from "../../lib/nutritionStats";
import { comparedSpan, periodAt, taskStats, timeStats, type DateSpan, type Period, type PeriodKind, type Share } from "../../lib/plannerStats";
import { weekdayOf } from "../../lib/recurrence";
import { weekdayName } from "../../lib/recurrenceText";
import { dateToJs, dayBounds, systemTimeZone } from "../../lib/time";
import { useToday } from "../../lib/useToday";
import { adherence, sessionVolume } from "../../lib/workoutStats";
import { useSettings } from "../../settings/SettingsProvider";
import { useNutritionLog } from "../health/nutrition/useNutritionLog";
import { useNutritionText } from "../health/nutrition/useNutritionText";
import { useHealthText } from "../health/useHealthText";
import { isOverdue } from "../tasks/taskFilters";
import { ColumnChart, type ChartRow } from "./ColumnChart";
import { RankBars } from "./RankBars";
import { StatTile } from "./StatTile";

const KINDS: readonly PeriodKind[] = ["week", "month", "quarter", "year"];
const GROUPS = ["category", "project", "tag"] as const;
const COLOR = "var(--color-section-stats)";
/** Bars of things without a color of their own ("no project"). */
const NEUTRAL = "var(--color-ink-muted)";
/** Workouts have no category; in the statistics they are one of their own. */
const WORKOUTS = "workouts";
const NOTHING_DONE: ReadonlySet<string> = new Set();

const NO_TASKS: Task[] = [];
const NOTHING_PLANNED: { events: EventOccurrence[]; blocks: TaskBlock[] } = { events: [], blocks: [] };

async function loadPlanned(span: DateSpan, timeZone: string) {
  const startInstant = dayBounds(span.start, timeZone).start;
  const endInstant = dayBounds(span.end, timeZone).end;
  const [events, blocks] = await Promise.all([
    eventsRepository.listInRange({ startInstant, endInstant, startDate: span.start, endDate: span.end }),
    timeBlocksRepository.listInRange(startInstant, endInstant),
  ]);
  return { events, blocks };
}

export function StatsPage() {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const { language, dateFormat, weekStart } = settings;
  const timeZone = systemTimeZone();
  const today = useToday();
  const [kind, setKind] = useState<PeriodKind>("month");
  const [offset, setOffset] = useState(0);
  const [group, setGroup] = useState<(typeof GROUPS)[number]>("category");

  const projects = useProjects();
  const tags = useTags();
  const categories = useEventCategories();
  const { habits, logs } = useHabits();
  const workouts = usePlannedWorkouts();
  const sessions = useSessions();
  const { byId: exercises } = useExercises();
  const healthText = useHealthText();
  const tasks = useQuery(() => tasksRepository.list(), NO_TASKS, ["tasks", "projects", "tags"]);

  const period = useMemo(() => periodAt(kind, today, offset, weekStart), [kind, today, offset, weekStart]);
  const previous = useMemo(() => periodAt(kind, today, offset - 1, weekStart), [kind, today, offset, weekStart]);
  // Both periods at once: the previous one is only compared with.
  const planned = useQuery(() => loadPlanned({ start: previous.start, end: period.end }, timeZone), NOTHING_PLANNED, ["events", "timeBlocks", "tasks"], `${previous.start} ${period.end}`);

  const compared = comparedSpan(period, previous, today);
  const done = useMemo(() => taskStats(tasks, period, period.buckets, timeZone), [tasks, period, timeZone]);
  const doneBefore = useMemo(() => taskStats(tasks, compared, [], timeZone), [tasks, compared.start, compared.end, timeZone]);
  const tagsOfTask = useMemo(() => new Map(tasks.map((task) => [task.id, task.tagIds])), [tasks]);
  const events = useMemo(() => {
    const ids = new Set(workouts.map((w) => w.eventId));
    return planned.events.map((e) => (ids.has(e.id) ? { ...e, categoryId: WORKOUTS } : e));
  }, [planned, workouts]);
  const time = useMemo(() => timeStats(events, planned.blocks, tagsOfTask, period, period.buckets, timeZone), [events, planned, tagsOfTask, period, timeZone]);
  const timeBefore = useMemo(() => timeStats(events, planned.blocks, tagsOfTask, previous, [], timeZone), [events, planned, tagsOfTask, previous, timeZone]);
  const habitRows = useMemo(
    () =>
      habits.map((habit) => {
        const dates = logs.get(habit.id) ?? NOTHING_DONE;
        return { habit, stats: habitStats(habit, dates, today, weekStart), rate: habitRate(habit, dates, period.start, period.end, today, weekStart) };
      }),
    [habits, logs, today, weekStart, period],
  );
  const training = useMemo(() => {
    const done = sessions.filter((s) => s.date >= period.start && s.date <= period.end);
    return {
      count: done.length,
      minutes: done.reduce((n, s) => n + (s.minutes ?? 0), 0),
      volume: done.reduce((n, s) => n + sessionVolume(s, exercises), 0),
      plan: adherence(workouts, period, today),
    };
  }, [sessions, workouts, exercises, period, today]);
  const targets = useTargets();
  const food = useNutritionLog(period.start, period.end);
  const nutrition = useMemo(() => periodNutrition(food.days, food.waterByDay, food.burned, targets, finishedSpan(period, today)), [food, targets, period, today]);
  const nutritionText = useNutritionText();
  const rates = habitRows.map((r) => r.rate).filter((r): r is number => r !== null);
  const overdue = tasks.filter((task) => isOverdue(task, today)).length;

  const number = useMemo(() => new Intl.NumberFormat(language), [language]);
  const signed = useMemo(() => new Intl.NumberFormat(language, { signDisplay: "always" }), [language]);
  const percent = (share: number) => new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 0 }).format(share);
  const duration = (minutes: number) => {
    // Minutes say nothing next to a hundred hours.
    const total = minutes >= 6000 ? Math.round(minutes / 60) * 60 : Math.round(minutes);
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (h === 0) return t("stats.minutes", { n: m });
    return m === 0 ? t("stats.hours", { n: number.format(h) }) : t("stats.hoursMinutes", { h: number.format(h), m });
  };
  const versus = (difference: number, text: string, sameDay: boolean) => (difference === 0 ? t("stats.sameAsPrevious") : t(sameDay ? "stats.versusSameDay" : "stats.versusPrevious", { n: text }));

  const labels = useMemo(() => bucketLabels(period, language, dateFormat), [period, language, dateFormat]);
  const taskRows: ChartRow[] = done.buckets.map((values, i) => ({ ...labels[i], values }));
  const timeRows: ChartRow[] = time.buckets.map((values, i) => ({ ...labels[i], values }));

  const bars = (shares: Share[], items: ColorItem[], none: string, format: (value: number) => string) => {
    const byId = new Map(items.map((i) => [i.id, i]));
    // Deleted projects, tags and categories read as "none".
    let rest = 0;
    const known = shares.flatMap(({ id, value }) => {
      const item = id === null ? undefined : byId.get(id);
      if (item) return [{ ...item, value, text: format(value) }];
      rest += value;
      return [];
    });
    return rest > 0 ? [...known, { id: "none", name: none, color: NEUTRAL, value: rest, text: format(rest) }] : known;
  };
  const timeBars = {
    category: bars(time.byCategory, [...categories, { id: WORKOUTS, name: t("health.workouts"), color: "var(--color-section-health)" }], t("calendar.noCategory"), duration),
    project: bars(time.byProject, projects, t("stats.noProject"), duration),
    tag: bars(time.byTag, tags, t("stats.noTag"), duration),
  }[group];

  return (
    <>
      <PageHeader title={t("nav.stats")} />
      <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <SegmentedControl
          label={t("stats.period")}
          size="sm"
          value={kind}
          onChange={(k) => {
            setKind(k);
            setOffset(0);
          }}
          options={KINDS.map((k) => ({ value: k, label: t(`stats.kinds.${k}`) }))}
        />
        <div className="flex items-center gap-1">
          <IconButton icon={ChevronLeft} label={t("stats.previous")} onClick={() => setOffset(offset - 1)} />
          <span aria-live="polite" className="font-bold tabular-nums">
            {periodTitle(period, language, dateFormat)}
          </span>
          <IconButton icon={ChevronRight} label={t("stats.next")} onClick={() => setOffset(offset + 1)} />
        </div>
        {offset !== 0 && (
          <Button size="sm" onClick={() => setOffset(0)}>
            {t("stats.current")}
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5">
        <dl className="grid grid-cols-2 gap-4 xl:grid-cols-5">
          <StatTile label={t("stats.completed")} value={number.format(done.completed)} hint={versus(done.completed - doneBefore.completed, signed.format(done.completed - doneBefore.completed), offset === 0)} />
          <StatTile label={t("stats.onTime")} value={done.completed === 0 ? "-" : percent((done.completed - done.late) / done.completed)} hint={t("stats.onTimeHint")} />
          <StatTile label={t("stats.overdue")} value={number.format(overdue)} hint={t("stats.overdueHint")} />
          <StatTile label={t("stats.planned")} value={duration(time.total)} hint={versus(time.total - timeBefore.total, `${time.total > timeBefore.total ? "+" : "-"}${duration(Math.abs(time.total - timeBefore.total))}`, false)} />
          <StatTile label={t("stats.habits")} value={rates.length === 0 ? "-" : percent(rates.reduce((a, b) => a + b, 0) / rates.length)} hint={t("stats.habitsHint")} />
        </dl>

        <Card title={t("stats.tasksTitle")} icon={ChartColumn} color={COLOR}>
          {done.completed === 0 ? (
            <EmptyState text={t("stats.tasksEmpty")} />
          ) : (
            <ColumnChart
              label={t("stats.tasksTitle")}
              rows={taskRows}
              format={(n) => number.format(n)}
              series={[
                { key: "onTime", name: t("stats.seriesOnTime"), color: "var(--color-chart-tasks)" },
                { key: "late", name: t("stats.seriesLate"), color: "var(--color-chart-late)" },
              ]}
            />
          )}
        </Card>

        <Card title={t("stats.timeTitle")} icon={Clock} color={COLOR}>
          {time.total === 0 ? (
            <EmptyState text={t("stats.timeEmpty")} />
          ) : (
            <>
              <ColumnChart
                label={t("stats.timeTitle")}
                rows={timeRows}
                format={duration}
                formatTick={(minutes) => t("stats.hours", { n: number.format(minutes / 60) })}
                minStep={60}
                series={[
                  { key: "events", name: t("stats.seriesEvents"), color: "var(--color-chart-events)" },
                  { key: "blocks", name: t("stats.seriesBlocks"), color: "var(--color-chart-blocks)" },
                ]}
              />
              <p className="mt-3 text-sm text-ink-muted">{t("stats.timeHint")}</p>
            </>
          )}
        </Card>

        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
          <Card title={t("stats.byProject")} icon={FolderKanban} color={COLOR}>
            {done.completed === 0 ? <EmptyState text={t("stats.tasksEmpty")} /> : <RankBars label={t("stats.byProject")} items={bars(done.byProject, projects, t("stats.noProject"), (n) => number.format(n))} />}
          </Card>
          <Card title={t("stats.timeBy")} icon={Tags} color={COLOR}>
            <div className="grid grid-cols-1 gap-4">
              <SegmentedControl label={t("stats.timeBy")} size="sm" value={group} onChange={setGroup} options={GROUPS.map((g) => ({ value: g, label: t(`stats.groups.${g}`) }))} />
              {timeBars.length === 0 ? <EmptyState text={t("stats.timeEmpty")} /> : <RankBars label={t(`stats.groups.${group}`)} items={timeBars} />}
              <p className="text-sm text-ink-muted">{t(`stats.groupHints.${group}`)}</p>
            </div>
          </Card>
        </div>

        <Card title={t("health.workouts")} icon={Dumbbell} color={COLOR}>
          {training.count === 0 && training.plan === null ? (
            <EmptyState text={t("stats.workoutsEmpty")} />
          ) : (
            <dl className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <StatTile label={t("workouts.workoutsDone")} value={number.format(training.count)} />
              <StatTile label={t("workouts.adherence")} value={training.plan === null ? "-" : percent(training.plan)} hint={t("workouts.adherenceHint")} />
              <StatTile label={t("workouts.volume")} value={healthText.metric(training.volume, "volume")} hint={t("workouts.volumeHint")} />
              <StatTile label={t("workouts.totalTime")} value={duration(training.minutes)} hint={t("workouts.totalTimeHint")} />
            </dl>
          )}
        </Card>

        <Card title={t("health.nutrition")} icon={Salad} color={COLOR}>
          {!nutrition.average && nutrition.water === null ? (
            <EmptyState text={t("stats.nutritionEmpty")} />
          ) : (
            <dl className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <StatTile label={t("nutrition.averageCalories")} value={nutrition.average ? nutritionText.kcal(nutrition.average.calories) : "-"} hint={t("nutrition.daysLogged", { n: nutrition.days })} />
              <StatTile label={t("nutrition.daysWithin")} value={nutrition.daysWithTarget === 0 ? "-" : t("nutrition.ofDays", { n: nutrition.daysWithin, total: nutrition.daysWithTarget })} hint={t("nutrition.daysWithinHint")} />
              <StatTile label={t("nutrition.averageProtein")} value={nutrition.average ? nutritionText.nutrient(nutrition.average, "protein") : "-"} hint={t("nutrition.daysLogged", { n: nutrition.days })} />
              <StatTile label={t("nutrition.averageWater")} value={nutrition.water === null ? "-" : nutritionText.amount(nutrition.water, "ml")} hint={t("nutrition.daysLogged", { n: nutrition.waterDays })} />
            </dl>
          )}
        </Card>

        <Card title={t("stats.habitsTitle")} icon={Repeat} color={COLOR}>
          {habitRows.length === 0 ? (
            <EmptyState text={t("stats.habitsEmpty")} />
          ) : (
            <RankBars
              label={t("stats.habitsTitle")}
              max={1}
              items={habitRows.map(({ habit, stats, rate }) => {
                const length = (n: number) => t(`habits.length.${stats.unit}`, { n });
                return {
                  id: habit.id,
                  name: habit.name,
                  color: habit.color,
                  value: rate ?? 0,
                  text: rate === null ? t("stats.noRate") : percent(rate),
                  hint: t("stats.streaks", { current: length(stats.current), best: length(stats.best) }),
                };
              })}
            />
          )}
        </Card>
      </div>
    </>
  );
}

type DateFormat = Parameters<typeof formatDateString>[1];

function periodTitle(period: Period, language: string, dateFormat: DateFormat): string {
  const start = dateToJs(period.start);
  if (period.kind === "year") return period.start.slice(0, 4);
  if (period.kind === "month") {
    const month = new Intl.DateTimeFormat(language, { month: "long" }).format(start);
    return `${month[0].toLocaleUpperCase(language)}${month.slice(1)} ${period.start.slice(0, 4)}`;
  }
  return `${formatDateString(period.start, dateFormat)} - ${formatDateString(period.end, dateFormat)}`;
}

/** Short text under a column and the full one for the tooltip and the table. */
function bucketLabels(period: Period, language: string, dateFormat: DateFormat): { label: string; title: string }[] {
  const month = new Intl.DateTimeFormat(language, { month: "short" });
  const monthYear = new Intl.DateTimeFormat(language, { month: "long", year: "numeric" });
  const dayMonth = new Intl.DateTimeFormat(language, { day: "numeric", month: "numeric" });
  return period.buckets.map(({ start, end }) => {
    const date = dateToJs(start);
    const day = formatDateString(start, dateFormat);
    switch (period.kind) {
      case "week":
        return { label: weekdayName(weekdayOf(start), language), title: `${weekdayName(weekdayOf(start), language)}, ${day}` };
      case "month":
        return { label: String(date.getDate()), title: `${weekdayName(weekdayOf(start), language)}, ${day}` };
      case "quarter":
        return { label: dayMonth.format(date), title: start === end ? day : `${day} - ${formatDateString(end, dateFormat)}` };
      case "year":
        return { label: month.format(date), title: monthYear.format(date) };
    }
  });
}
