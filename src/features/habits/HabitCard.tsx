import { memo, useMemo } from "react";
import { Check, Pencil } from "lucide-react";
import { useTranslation } from "react-i18next";
import { IconButton } from "../../components/ui/Button";
import { ColorDot } from "../../components/ui/ColorSwatches";
import { habitsRepository, type Habit } from "../../data/habitsRepository";
import { formatDateString, formatPercent } from "../../lib/format";
import { habitStats, isScheduled } from "../../lib/habitStats";
import { weekdayOf } from "../../lib/recurrence";
import { weekdayName } from "../../lib/recurrenceText";
import { useSettings } from "../../settings/SettingsProvider";
import { readableOn } from "../../theme/tokens";
import { HabitHeatmap } from "./HabitHeatmap";
import { useScheduleText } from "./useScheduleText";

export interface HabitCardProps {
  habit: Habit;
  done: ReadonlySet<string>;
  /** The seven dates to check off. */
  week: string[];
  today: string;
  onEdit: (habit: Habit) => void;
}

export const HabitCard = memo(function HabitCard({ habit, done, week, today, onEdit }: HabitCardProps) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const scheduleText = useScheduleText();
  const stats = useMemo(() => habitStats(habit, done, today, settings.weekStart), [habit, done, today, settings.weekStart]);
  const length = (n: number) => t(`habits.length.${stats.unit}`, { n });

  return (
    <article aria-label={habit.name} className="ui-card grid gap-5 p-5 xl:grid-cols-[minmax(0,1fr)_auto]">
      <div className="grid content-start gap-4">
        <header className="flex items-start gap-3">
          <span className="mt-1.5">
            <ColorDot color={habit.color} size={12} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="ui-heading text-lg break-words">{habit.name}</h2>
            <p className="text-sm text-ink-muted">{scheduleText(habit.schedule)}</p>
          </div>
          <IconButton icon={Pencil} size={16} label={t("tasks.editNamed", { name: habit.name })} onClick={() => onEdit(habit)} />
        </header>

        <div role="group" aria-label={t("habits.week")} className="flex flex-wrap gap-2">
          {week.map((date) => {
            const checked = done.has(date);
            const weekday = weekdayOf(date);
            return (
              <button
                key={date}
                type="button"
                aria-pressed={checked}
                aria-label={`${weekdayName(weekday, settings.language, "long")}, ${formatDateString(date, settings.dateFormat)}`}
                aria-current={date === today ? "date" : undefined}
                disabled={date > today}
                data-scheduled={isScheduled(habit, date) || undefined}
                onClick={() => habitsRepository.setDone(habit.id, date, !checked)}
                className="ui-habit-day"
                style={checked ? { backgroundColor: habit.color, borderColor: habit.color, color: readableOn(habit.color) } : undefined}
              >
                <span className="text-xs">{weekdayName(weekday, settings.language)}</span>
                {checked ? <Check size={18} strokeWidth={3} aria-hidden="true" /> : <span className="text-sm leading-[18px] tabular-nums">{Number(date.slice(8))}</span>}
              </button>
            );
          })}
        </div>

        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          <Stat label={t("habits.current")} value={length(stats.current)} />
          <Stat label={t("habits.best")} value={length(stats.best)} />
          <Stat label={t(`habits.rate.${stats.unit}`)} value={stats.rate === null ? "-" : formatPercent(stats.rate, settings.language)} />
        </dl>
      </div>
      <HabitHeatmap habit={habit} done={done} today={today} />
    </article>
  );
});

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="ui-number text-xl font-extrabold tabular-nums">{value}</dd>
    </div>
  );
}
