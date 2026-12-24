import { memo, useMemo } from "react";
import { Pencil } from "lucide-react";
import { useTranslation } from "react-i18next";
import { IconButton } from "../../components/ui/Button";
import { habitsRepository } from "../../data/habitsRepository";
import { formatDateString, formatPercent } from "../../lib/format";
import { habitStats, isScheduled } from "../../lib/habitStats";
import { weekdayOf } from "../../lib/recurrence";
import { weekdayName } from "../../lib/recurrenceText";
import { useSettings } from "../../settings/SettingsProvider";
import { Stat, type HabitCardProps } from "./HabitCard";
import { HabitHeatmap } from "./HabitHeatmap";
import { useScheduleText } from "./useScheduleText";

/** Name, seven days and half a year. In a narrow window the half year goes under the name. */
const COLUMNS = "grid grid-cols-[minmax(0,1fr)_auto] gap-x-8 min-[1180px]:grid-cols-[minmax(0,1fr)_auto_387px]";

/** The days above the columns of all habits. */
export function WeekHead({ week, today }: { week: string[]; today: string }) {
  const { language } = useSettings().settings;
  return (
    <div aria-hidden="true" className={`${COLUMNS} ui-sheet-rule`}>
      <div className="col-start-2 flex">
        {week.map((date) => {
          const weekday = weekdayOf(date);
          return (
            <span key={date} className={`-ml-px grid w-[45px] justify-items-center pt-1 pb-1.5 text-sm ${date === today ? "bg-ink text-surface" : weekday > 5 ? "text-danger" : ""}`}>
              {weekdayName(weekday, language)}
              <span className="ui-figure text-[25px]">{Number(date.slice(8))}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** A habit as one line of a wall calendar, where the days that are done get crossed off. */
export const HabitLine = memo(function HabitLine({ habit, done, week, today, onEdit }: HabitCardProps) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const scheduleText = useScheduleText();
  const stats = useMemo(() => habitStats(habit, done, today, settings.weekStart), [habit, done, today, settings.weekStart]);
  const length = (n: number) => t(`habits.length.${stats.unit}`, { n });

  return (
    <article aria-label={habit.name} className={`${COLUMNS} ui-sheet-row gap-y-4 py-5`}>
      <div>
        <header className="flex items-start gap-2">
          <div className="min-w-0">
            <h2 className="ui-heading break-words">{habit.name}</h2>
            <p className="text-sm text-ink-muted">{scheduleText(habit.schedule)}</p>
          </div>
          <IconButton icon={Pencil} size={16} label={t("tasks.editNamed", { name: habit.name })} onClick={() => onEdit(habit)} className="-mt-0.5" />
        </header>
        <dl className="mt-3 flex flex-wrap gap-x-7 gap-y-2">
          <Stat label={t("habits.current")} value={length(stats.current)} />
          <Stat label={t("habits.best")} value={length(stats.best)} />
          <Stat label={t(`habits.rate.${stats.unit}`)} value={stats.rate === null ? "-" : formatPercent(stats.rate, settings.language)} />
        </dl>
      </div>
      <div role="group" aria-label={t("habits.week")} className="flex">
        {week.map((date) => (
          <button
            key={date}
            type="button"
            aria-pressed={done.has(date)}
            aria-label={`${weekdayName(weekdayOf(date), settings.language, "long")}, ${formatDateString(date, settings.dateFormat)}`}
            aria-current={date === today ? "date" : undefined}
            disabled={date > today}
            data-scheduled={isScheduled(habit, date) || undefined}
            onClick={() => habitsRepository.setDone(habit.id, date, !done.has(date))}
            className="ui-cross-day"
          >
            {done.has(date) && (
              <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="4">
                <path d="M4 5 26 25M25 4 5 26" />
              </svg>
            )}
          </button>
        ))}
      </div>
      <div className="min-w-0 max-[1179px]:col-span-2">
        <HabitHeatmap habit={habit} done={done} today={today} />
      </div>
    </article>
  );
});
