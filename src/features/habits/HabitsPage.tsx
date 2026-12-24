import { useCallback, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, IconButton } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import type { Habit } from "../../data/habitsRepository";
import { useHabits } from "../../data/useQuery";
import { formatDateString } from "../../lib/format";
import { weekStartOf } from "../../lib/habitStats";
import { addDays } from "../../lib/time";
import { useToday } from "../../lib/useToday";
import { useSettings } from "../../settings/SettingsProvider";
import { useSheet } from "../../theme/useSheet";
import { HabitCard } from "./HabitCard";
import { HabitDialog } from "./HabitDialog";
import { HabitLine, WeekHead } from "./HabitLine";

const NOTHING_DONE: ReadonlySet<string> = new Set();

export function HabitsPage() {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const today = useToday();
  const sheet = useSheet();
  const Line = sheet ? HabitLine : HabitCard;
  const { habits, logs } = useHabits();
  const [weeksBack, setWeeksBack] = useState(0);
  const [editing, setEditing] = useState<{ habit?: Habit } | null>(null);
  const edit = useCallback((habit: Habit) => setEditing({ habit }), []);

  const week = useMemo(() => {
    const start = addDays(weekStartOf(today, settings.weekStart), -7 * weeksBack);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [today, settings.weekStart, weeksBack]);

  return (
    <>
      <PageHeader
        title={t("nav.habits")}
        actions={
          <Button size="sm" variant="primary" icon={Plus} onClick={() => setEditing({})}>
            {t("habits.new")}
          </Button>
        }
      />
      {habits.length === 0 ? (
        <EmptyState text={t("habits.empty")} />
      ) : (
        <div className={`grid grid-cols-1 ${sheet ? "" : "gap-5"}`}>
          <div className="-my-1 flex items-center gap-1">
            <IconButton icon={ChevronLeft} label={t("habits.previousWeek")} onClick={() => setWeeksBack(weeksBack + 1)} />
            <span aria-live="polite" className="font-semibold tabular-nums">
              {formatDateString(week[0], settings.dateFormat)} - {formatDateString(week[6], settings.dateFormat)}
            </span>
            <IconButton icon={ChevronRight} label={t("habits.nextWeek")} disabled={weeksBack === 0} onClick={() => setWeeksBack(weeksBack - 1)} />
          </div>
          {sheet && <WeekHead week={week} today={today} />}
          {habits.map((habit) => (
            <Line key={habit.id} habit={habit} done={logs.get(habit.id) ?? NOTHING_DONE} week={week} today={today} onEdit={edit} />
          ))}
        </div>
      )}
      {editing && <HabitDialog habit={editing.habit} usedColors={habits.map((h) => h.color)} onClose={() => setEditing(null)} />}
    </>
  );
}
