import { useMemo, useState } from "react";
import { CalendarRange, ChevronLeft, ChevronRight, TrendingUp } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, IconButton } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { useTargets } from "../../../data/useQuery";
import { formatDateString } from "../../../lib/format";
import { finishedSpan, movingAverage, periodNutrition, smoothedWeights, targetOn, weekOf } from "../../../lib/nutritionStats";
import { addDays } from "../../../lib/time";
import { toShown } from "../../../lib/units";
import { useToday } from "../../../lib/useToday";
import { useSettings } from "../../../settings/SettingsProvider";
import { StatList, StatTile } from "../../stats/StatTile";
import { TrendChart, type TrendRow } from "../../stats/TrendChart";
import { useHealthText } from "../useHealthText";
import { NutrientBars, ProgressBar } from "./NutrientBars";
import { SuggestionCard } from "./SuggestionCard";
import { useNutritionLog, useWeights } from "./useNutritionLog";
import { useNutritionText } from "./useNutritionText";

const COLOR = "var(--color-section-health)";
const RANGES = [30, 90, 180, 365] as const;
/** Days of the average intake. */
const WINDOW = 7;

/** Averages of a week, and the weight next to what was eaten. */
export function AnalysisView() {
  return (
    <div className="ui-sections grid grid-cols-1 gap-5">
      <SuggestionCard always />
      <WeekCard />
      <TrendCard />
    </div>
  );
}

function WeekCard() {
  const { t } = useTranslation();
  const { weekStart, dateFormat } = useSettings().settings;
  const text = useNutritionText();
  const today = useToday();
  const [offset, setOffset] = useState(0);
  const week = weekOf(addDays(today, offset * 7), weekStart);
  const { days, waterByDay, burned } = useNutritionLog(week.start, week.end);
  const targets = useTargets();
  const summary = useMemo(() => periodNutrition(days, waterByDay, burned, targets, finishedSpan(week, today)), [days, waterByDay, burned, targets, week.start, week.end, today]);
  const { average, target } = summary;

  return (
    <Card
      title={t("nutrition.weekTitle")}
      icon={CalendarRange}
      color={COLOR}
      action={
        <span className="flex items-center gap-1">
          <IconButton icon={ChevronLeft} label={t("habits.previousWeek")} onClick={() => setOffset(offset - 1)} />
          <span aria-live="polite" className="text-sm font-semibold tabular-nums">
            {formatDateString(week.start, dateFormat)} - {formatDateString(week.end, dateFormat)}
          </span>
          <IconButton icon={ChevronRight} label={t("habits.nextWeek")} disabled={offset === 0} onClick={() => setOffset(offset + 1)} />
        </span>
      }
    >
      {!average && summary.water === null ? (
        <EmptyState text={t("nutrition.weekEmpty")} />
      ) : (
        <div className="grid grid-cols-1 gap-5">
          <StatList>
            <StatTile label={t("nutrition.averageCalories")} value={average ? text.kcal(average.calories) : "-"} hint={t("nutrition.daysLogged", { n: summary.days })} />
            <StatTile label={t("nutrition.daysWithin")} value={summary.daysWithTarget === 0 ? "-" : t("nutrition.ofDays", { n: summary.daysWithin, total: summary.daysWithTarget })} hint={t("nutrition.daysWithinHint")} />
            <StatTile label={t("nutrition.averageBurned")} value={text.kcal(summary.burned)} hint={t("nutrition.averageBurnedHint")} />
            <StatTile label={t("nutrition.averageWater")} value={summary.water === null ? "-" : text.amount(summary.water, "ml")} hint={t("nutrition.daysLogged", { n: summary.waterDays })} />
          </StatList>
          {average && (
            <section className="grid grid-cols-1 gap-3">
              <h3 className="ui-subheading text-sm font-bold">{t("nutrition.averagesTitle")}</h3>
              <ProgressBar label={t("nutrition.calories")} value={average.calories} target={target ? target.calories + summary.burned : null} format={text.kcal} limit />
              <NutrientBars values={average} target={target ?? null} />
            </section>
          )}
        </div>
      )}
      {offset === 0 && <p className="mt-4 text-sm text-ink-muted">{t("nutrition.todayLater")}</p>}
      {offset !== 0 && (
        <Button size="sm" className="mt-4" onClick={() => setOffset(0)}>
          {t("nutrition.thisWeek")}
        </Button>
      )}
    </Card>
  );
}

function TrendCard() {
  const { t } = useTranslation();
  const { language, dateFormat } = useSettings().settings;
  const text = useNutritionText();
  const healthText = useHealthText();
  const today = useToday();
  const [range, setRange] = useState<(typeof RANGES)[number]>(90);
  const start = addDays(today, 1 - range);
  // A week more, so that the average is right from the first day on.
  const { days } = useNutritionLog(addDays(start, 1 - WINDOW), today);
  const weights = useWeights();
  const targets = useTargets();
  const { units } = healthText;

  const weightRows = useMemo((): TrendRow[] => {
    // Smoothed over the whole history, only then cut to the range.
    const smooth = smoothedWeights(weights);
    return weights.map((w, i) => ({ date: w.date, values: { weight: toShown(w.value, "weight", units), trend: toShown(smooth[i].value, "weight", units) } })).filter((r) => r.date >= start && r.date <= today);
  }, [weights, units, start, today]);
  const intakeRows = useMemo((): TrendRow[] => {
    const daily = days.map((d) => ({ date: d.date, value: d.values.calories }));
    return movingAverage(daily, WINDOW)
      .map((d, i) => ({ date: d.date, values: { day: daily[i].value, average: d.value, target: targetOn(targets, d.date)?.calories } }))
      .filter((r) => r.date >= start && r.date < today);
  }, [days, targets, start, today]);

  const shortDate = useMemo(() => new Intl.DateTimeFormat(language, { day: "numeric", month: "numeric", year: range > 200 ? "2-digit" : undefined }), [language, range]);
  const shared = { span: { start, end: today }, formatDate: (date: string) => formatDateString(date, dateFormat), formatShortDate: (date: Date) => shortDate.format(date) };

  return (
    <Card title={t("nutrition.trendTitle")} icon={TrendingUp} color={COLOR}>
      <div className="grid grid-cols-1 gap-5">
        <SegmentedControl size="sm" label={t("stats.period")} value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r, label: t(`nutrition.ranges.${r}`) }))} />
        {weightRows.length === 0 ? (
          <EmptyState text={t("nutrition.noWeights")} />
        ) : (
          <TrendChart
            {...shared}
            label={`${t("body.types.weight")}, ${healthText.unit("weight")}`}
            rows={weightRows}
            series={[
              { key: "weight", name: t("nutrition.weighings"), color: "var(--color-chart-tasks)", kind: "dots" },
              { key: "trend", name: t("nutrition.weightTrend"), color: "var(--color-chart-tasks)", kind: "line" },
            ]}
            format={(v) => `${healthText.count(v)} ${healthText.unit("weight")}`}
            formatTick={healthText.count}
          />
        )}
        {intakeRows.length === 0 ? (
          <EmptyState text={t("nutrition.noIntake")} />
        ) : (
          <TrendChart
            {...shared}
            label={t("nutrition.intakeTitle")}
            rows={intakeRows}
            series={[
              { key: "day", name: t("nutrition.perDay"), color: "var(--color-chart-events)", kind: "dots" },
              { key: "average", name: t("nutrition.weekAverage"), color: "var(--color-chart-events)", kind: "line" },
              ...(intakeRows.some((r) => r.values.target !== undefined) ? [{ key: "target", name: t("nutrition.base"), color: "var(--color-ink-muted)", kind: "dashes" as const }] : []),
            ]}
            format={text.kcal}
            formatTick={text.number}
          />
        )}
        <p className="text-sm text-ink-muted">{t("nutrition.trendHint")}</p>
      </div>
    </Card>
  );
}

