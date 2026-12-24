import { memo, useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { Habit } from "../../data/habitsRepository";
import { dateToJs } from "../../lib/time";
import { formatDateString } from "../../lib/format";
import { heatmapWeeks, isScheduled } from "../../lib/habitStats";
import { useSettings } from "../../settings/SettingsProvider";

const WEEKS = 26;
const CELL = 12;
const GAP = 3;

interface HabitHeatmapProps {
  habit: Habit;
  done: ReadonlySet<string>;
  today: string;
}

/** Half a year of days: a column is a week, a filled cell is a day the habit was done. */
export const HabitHeatmap = memo(function HabitHeatmap({ habit, done, today }: HabitHeatmapProps) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const weeks = useMemo(() => heatmapWeeks(today, settings.weekStart, WEEKS), [today, settings.weekStart]);
  const count = weeks.flat().filter((d) => done.has(d)).length;
  const monthName = useMemo(() => new Intl.DateTimeFormat(settings.language, { month: "short" }), [settings.language]);
  const step = CELL + GAP;
  const top = 16;

  // A month is named above the first week that starts in it, unless the next name would touch it.
  const months = weeks.flatMap((week, i) => {
    const month = week[0].slice(0, 7);
    const next = weeks.findIndex((w, j) => j > i && w[0].slice(0, 7) !== month);
    const isFirst = i === 0 || weeks[i - 1][0].slice(0, 7) !== month;
    return isFirst && (next === -1 ? weeks.length - i : next - i) >= 3 ? [{ x: i * step, name: monthName.format(dateToJs(week[0])) }] : [];
  });

  const stateOf = (date: string) => {
    if (done.has(date)) return "done";
    // "N times a week" has no fixed days, so none of them can be missed.
    if (habit.schedule.kind === "weekly") return "none";
    if (!isScheduled(habit, date)) return "free";
    return date === today ? "open" : "missed";
  };

  return (
    <figure className="grid gap-2">
      <svg
        role="img"
        aria-label={t("habits.heatmapLabel", { n: count })}
        width={WEEKS * step - GAP}
        height={top + 7 * step - GAP}
        className="block max-w-full"
        viewBox={`0 0 ${WEEKS * step - GAP} ${top + 7 * step - GAP}`}
      >
        {months.map((m) => (
          <text key={m.x} x={m.x} y={10} className="fill-ink-muted text-[11px]">
            {m.name}
          </text>
        ))}
        {weeks.map((week, x) =>
          week.map((date, y) => {
            if (date > today) return null;
            const state = stateOf(date);
            return (
              <rect key={date} x={x * step} y={top + y * step} width={CELL} height={CELL} rx={3} className={`ui-heat ui-heat-${state}`} style={state === "done" ? { fill: habit.color } : undefined}>
                <title>{`${formatDateString(date, settings.dateFormat)}: ${t(`habits.day.${state}`)}`}</title>
              </rect>
            );
          }),
        )}
      </svg>
      <figcaption aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
        {(habit.schedule.kind === "weekly" ? (["done", "none"] as const) : (["done", "missed", "free"] as const)).map((state) => (
          <span key={state} className="inline-flex items-center gap-1.5">
            <svg width={CELL} height={CELL}>
              <rect width={CELL} height={CELL} rx={3} className={`ui-heat ui-heat-${state}`} style={state === "done" ? { fill: habit.color } : undefined} />
            </svg>
            {t(`habits.day.${state}`)}
          </span>
        ))}
      </figcaption>
    </figure>
  );
});
