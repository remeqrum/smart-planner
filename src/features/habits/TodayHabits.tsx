import { useTranslation } from "react-i18next";
import { ColorDot } from "../../components/ui/ColorSwatches";
import { EmptyState } from "../../components/ui/EmptyState";
import { habitsRepository, type Habit } from "../../data/habitsRepository";
import { useHabits } from "../../data/useQuery";
import { doneInWeek, habitStats, isDueToday, weekStartOf } from "../../lib/habitStats";
import { useSettings } from "../../settings/SettingsProvider";

const NOTHING_DONE: ReadonlySet<string> = new Set();

/** Habits planned for today, and the text for when there are none. */
export function useTodayHabits(today: string) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const { habits, logs } = useHabits();
  const doneOf = (habit: Habit) => logs.get(habit.id) ?? NOTHING_DONE;
  const due = habits.filter((h) => isDueToday(h, doneOf(h), today, settings.weekStart));
  return { due, doneOf, emptyText: t(habits.length === 0 ? "today.habitsEmpty" : "today.habitsNone") };
}

/** Habits to do today, with their streaks. */
export function TodayHabits({ today }: { today: string }) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const { due, doneOf, emptyText } = useTodayHabits(today);

  if (due.length === 0) return <EmptyState text={emptyText} />;
  return (
    <ul className="-mx-3 grid grid-cols-1">
      {due.map((habit) => {
        const done = doneOf(habit);
        const stats = habitStats(habit, done, today, settings.weekStart);
        const notes = [
          habit.schedule.kind === "weekly" ? t("habits.weekProgress", { done: doneInWeek(done, weekStartOf(today, settings.weekStart)), total: habit.schedule.times }) : "",
          stats.current > 0 ? t("habits.streak", { length: t(`habits.length.${stats.unit}`, { n: stats.current }) }) : "",
        ].filter(Boolean);
        return (
          <li key={habit.id}>
            <label className="flex cursor-pointer items-center gap-3 rounded-control px-3 py-2.5 transition-[background-color] duration-150 ease-out hover:bg-surface-alt">
              <input type="checkbox" className="ui-checkbox" checked={done.has(today)} onChange={(e) => habitsRepository.setDone(habit.id, today, e.target.checked)} />
              <span className="min-w-0 flex-1">
                <span className={`block truncate font-medium ${done.has(today) ? "text-ink-muted" : ""}`}>{habit.name}</span>
                {notes.length > 0 && <span className="block text-xs text-ink-muted tabular-nums">{notes.join(" · ")}</span>}
              </span>
              <ColorDot color={habit.color} />
            </label>
          </li>
        );
      })}
    </ul>
  );
}
