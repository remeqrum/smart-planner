import { useMemo, useState } from "react";
import { BicepsFlexed, ChartColumn, TrendingUp, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Select } from "../../../components/ui/fields";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { useExercises, usePlannedWorkouts, useSessions } from "../../../data/useQuery";
import { formatDateString } from "../../../lib/format";
import { weekStartOf } from "../../../lib/habitStats";
import { addDays, dateToJs } from "../../../lib/time";
import { useToday } from "../../../lib/useToday";
import { MUSCLES, type ExerciseType } from "../../../lib/workouts";
import { adherence, daysSinceTrained, exerciseProgress, METRICS, muscleSets, weeklyStats, type Metric } from "../../../lib/workoutStats";
import { useSettings } from "../../../settings/SettingsProvider";
import { ColumnChart } from "../../stats/ColumnChart";
import { LineChart } from "../../stats/LineChart";
import { RankBars } from "../../stats/RankBars";
import { StatTile } from "../../stats/StatTile";
import { useHealthText } from "../useHealthText";

const COLOR = "var(--color-section-health)";
const CHART_COLOR = "var(--color-chart-tasks)";
const WEEKS = [8, 12, 26, 52];
const SPANS = ["thisWeek", "lastWeek", "average"] as const;
const AVERAGE_WEEKS = 4;
const WEEKLY = ["workouts", "volume", "minutes"] as const;
const DURATIONS: readonly Metric[] = ["longest", "time", "pace"];

/** How the workouts develop: by week, by muscle and by exercise. */
export function ProgressView() {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const { language, dateFormat, weekStart, muscleIdleDays } = settings;
  const text = useHealthText();
  const today = useToday();
  const sessions = useSessions();
  const planned = usePlannedWorkouts();
  const { byId } = useExercises();
  const [weeks, setWeeks] = useState(12);
  const [weekly, setWeekly] = useState<(typeof WEEKLY)[number]>("workouts");
  const [span, setSpan] = useState<(typeof SPANS)[number]>("thisWeek");
  const [chosen, setChosen] = useState("");
  const [metrics, setMetrics] = useState<Partial<Record<ExerciseType, Metric>>>({});

  const rows = useMemo(() => weeklyStats(sessions, planned, byId, today, weeks, weekStart), [sessions, planned, byId, today, weeks, weekStart]);
  const plan = adherence(planned, { start: rows[0].start, end: today }, today);
  const total = (key: "workouts" | "volume" | "minutes") => rows.reduce((n, w) => n + w[key], 0);

  const monday = weekStartOf(today, weekStart);
  const sets = useMemo(() => {
    if (span === "thisWeek") return muscleSets(sessions, byId, { start: monday, end: today });
    if (span === "lastWeek") return muscleSets(sessions, byId, { start: addDays(monday, -7), end: addDays(monday, -1) });
    // Only whole weeks: a week that has just begun would pull the average down.
    const all = muscleSets(sessions, byId, { start: addDays(monday, -7 * AVERAGE_WEEKS), end: addDays(monday, -1) });
    for (const m of MUSCLES) all[m] /= AVERAGE_WEEKS;
    return all;
  }, [sessions, byId, span, monday, today]);
  const ago = useMemo(() => daysSinceTrained(sessions, byId, today), [sessions, byId, today]);
  const idle = MUSCLES.filter((m) => (ago[m] ?? Infinity) >= muscleIdleDays);

  // The exercises that were done, the latest ones first.
  const done = useMemo(() => [...new Set(sessions.flatMap((s) => s.exercises.filter((e) => e.sets.some((x) => x.done)).map((e) => e.exerciseId)))].flatMap((id) => byId.get(id) ?? []), [sessions, byId]);
  const exercise = done.find((e) => e.id === chosen) ?? done[0];
  const metric = exercise && (metrics[exercise.type] ?? METRICS[exercise.type][0]);
  const points = useMemo(
    () => (exercise && metric ? exerciseProgress(sessions, exercise.id, metric).map((p) => ({ id: p.sessionId, date: p.date, value: text.metricShown(p.value, metric) })) : []),
    [sessions, exercise, metric, text],
  );

  const dayMonth = useMemo(() => new Intl.DateTimeFormat(language, { day: "numeric", month: "numeric" }), [language]);
  const monthYear = useMemo(() => new Intl.DateTimeFormat(language, { day: "numeric", month: "numeric", year: "2-digit" }), [language]);
  const percent = (share: number) => new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 0 }).format(share);

  if (sessions.length === 0) return <EmptyState text={t("workouts.progressEmpty")} />;

  const weeklyFormat = { workouts: text.count, volume: (kg: number) => text.metricText(kg, "volume"), minutes: (n: number) => t("workouts.minutesShort", { n: text.count(n) }) }[weekly];
  return (
    <div className="grid grid-cols-1 gap-5">
      <Card title={t("workouts.byWeek")} icon={ChartColumn} color={COLOR}>
        <div className="grid grid-cols-1 gap-4">
          <SegmentedControl size="sm" label={t("workouts.period")} value={weeks} onChange={setWeeks} options={WEEKS.map((n) => ({ value: n, label: t("workouts.weeksShort", { n }) }))} />
          <dl className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatTile label={t("workouts.workoutsDone")} value={text.count(total("workouts"))} hint={t("workouts.perWeek", { n: text.count(Math.round((total("workouts") / weeks) * 10) / 10) })} />
            <StatTile label={t("workouts.adherence")} value={plan === null ? "-" : percent(plan)} hint={t("workouts.adherenceHint")} />
            <StatTile label={t("workouts.volume")} value={text.metric(total("volume"), "volume")} hint={t("workouts.volumeHint")} />
            <StatTile label={t("workouts.totalTime")} value={t("workouts.hoursShort", { n: text.count(Math.round(total("minutes") / 6) / 10) })} hint={t("workouts.totalTimeHint")} />
          </dl>
          <SegmentedControl size="sm" label={t("workouts.whatToShow")} value={weekly} onChange={setWeekly} options={WEEKLY.map((w) => ({ value: w, label: t(`workouts.weekly.${w}`) }))} />
          <ColumnChart
            label={t(`workouts.weekly.${weekly}`)}
            rows={rows.map((w) => ({
              label: dayMonth.format(dateToJs(w.start)),
              title: `${formatDateString(w.start, dateFormat)} - ${formatDateString(w.end, dateFormat)}`,
              values: { value: weekly === "volume" ? text.metricShown(w.volume, "volume") : w[weekly] },
            }))}
            format={weeklyFormat}
            formatTick={text.count}
            series={[{ key: "value", name: t(`workouts.weekly.${weekly}`), color: CHART_COLOR }]}
          />
        </div>
      </Card>

      <Card title={t("workouts.byMuscle")} icon={BicepsFlexed} color={COLOR}>
        <div className="grid grid-cols-1 gap-4">
          {idle.length > 0 && (
            <p className="flex items-start gap-2 rounded-control bg-surface-alt p-3 text-sm">
              <TriangleAlert size={18} strokeWidth={2.4} aria-hidden="true" className="shrink-0 text-danger" />
              <span>{t("workouts.idleMuscles", { n: muscleIdleDays, list: idle.map((m) => t(`workouts.muscles.${m}`)).join(", ") })}</span>
            </p>
          )}
          <SegmentedControl size="sm" label={t("workouts.period")} value={span} onChange={setSpan} options={SPANS.map((s) => ({ value: s, label: t(`workouts.spans.${s}`) }))} />
          <RankBars
            label={t("workouts.byMuscle")}
            columns
            items={[...MUSCLES]
              .sort((a, b) => sets[b] - sets[a])
              .map((m) => ({
                id: m,
                name: t(`workouts.muscles.${m}`),
                color: CHART_COLOR,
                value: sets[m],
                text: t("workouts.setsCount", { n: text.count(Math.round(sets[m] * 10) / 10) }),
                hint: ago[m] === null ? t("workouts.neverTrained") : ago[m] === 0 ? t("workouts.trainedToday") : t("workouts.trainedAgo", { n: ago[m] }),
                warn: idle.includes(m),
              }))}
          />
          <p className="text-sm text-ink-muted">{t("workouts.muscleHint")}</p>
        </div>
      </Card>

      <Card title={t("workouts.byExercise")} icon={TrendingUp} color={COLOR}>
        {!exercise || !metric ? (
          <EmptyState text={t("workouts.progressEmpty")} />
        ) : (
          <div className="grid grid-cols-1 gap-4">
            <Select className="w-full max-w-md" aria-label={t("workouts.exercise")} value={exercise.id} onChange={(e) => setChosen(e.target.value)}>
              {done.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </Select>
            <SegmentedControl size="sm" label={t("workouts.whatToShow")} value={metric} onChange={(m) => setMetrics({ ...metrics, [exercise.type]: m })} options={METRICS[exercise.type].map((m) => ({ value: m as Metric, label: t(`workouts.metrics.${m}`) }))} />
            {points.length === 0 ? (
              <EmptyState text={t("workouts.metricEmpty")} />
            ) : (
              <LineChart
                label={`${exercise.name}: ${t(`workouts.metrics.${metric}`)}`}
                points={points}
                color={CHART_COLOR}
                seconds={DURATIONS.includes(metric)}
                formatDate={(date) => formatDateString(date, dateFormat)}
                formatShortDate={(date) => monthYear.format(date)}
                format={(v) => text.metricText(v, metric)}
                formatTick={(v) => (DURATIONS.includes(metric) ? text.metricText(v, "time") : text.count(v))}
              />
            )}
            {metric === "oneRepMax" && <p className="text-sm text-ink-muted">{t("workouts.oneRepMaxHint")}</p>}
          </div>
        )}
      </Card>
    </div>
  );
}
