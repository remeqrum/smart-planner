import { useMemo, useState } from "react";
import { CalendarPlus, ClipboardCheck, ClipboardList, Dumbbell } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../../app/editors";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { useExercises, usePlannedWorkouts, useSessions } from "../../../data/useQuery";
import { formatDateString, formatInstantTime } from "../../../lib/format";
import { weekdayOf } from "../../../lib/recurrence";
import { weekdayName } from "../../../lib/recurrenceText";
import { addDays } from "../../../lib/time";
import { useToday } from "../../../lib/useToday";
import { workoutStatus } from "../../../lib/workouts";
import { sessionVolume } from "../../../lib/workoutStats";
import { useSettings } from "../../../settings/SettingsProvider";
import { useHealthText } from "../useHealthText";
import { StatusChip } from "./StatusChip";

const COLOR = "var(--color-section-health)";
const DAYS_BACK = 14;
const DAYS_AHEAD = 14;
const PAGE = 20;

/** What is planned and what was done. */
export function JournalView() {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const editors = useEditors();
  const today = useToday();
  const text = useHealthText();
  const planned = usePlannedWorkouts();
  const sessions = useSessions();
  const { byId } = useExercises();
  const [limit, setLimit] = useState(PAGE);

  // Missed ones stay in sight for a while: the results can still be entered.
  const near = useMemo(
    () => planned.filter((w) => w.sessionId === null && w.date >= addDays(today, -DAYS_BACK) && w.date <= addDays(today, DAYS_AHEAD)),
    [planned, today],
  );
  const day = (date: string) => (date === today ? t("common.today") : date === addDays(today, 1) ? t("common.tomorrow") : `${weekdayName(weekdayOf(date), settings.language)}, ${formatDateString(date, settings.dateFormat)}`);

  return (
    <div className="ui-sections grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
      <Card
        title={t("workouts.upcoming")}
        icon={ClipboardList}
        color={COLOR}
        action={
          <Button size="sm" icon={CalendarPlus} onClick={() => editors.planWorkout()}>
            {t("workouts.planWorkout")}
          </Button>
        }
      >
        {near.length === 0 ? (
          <EmptyState text={t("workouts.upcomingEmpty")} />
        ) : (
          <ul className="ui-rows -mx-3 grid grid-cols-1">
            {near.map((w) => {
              const status = workoutStatus(w, today);
              return (
                <li key={w.id} className="flex items-center gap-2 rounded-control pr-3 transition-[background-color] duration-150 ease-out hover:bg-surface-alt">
                  <button type="button" onClick={() => editors.openWorkout(w.id)} className="min-w-0 flex-1 cursor-pointer rounded-control py-2 pl-3 text-left">
                    <span className="block truncate font-medium">{w.title}</span>
                    <span className="block text-xs text-ink-muted tabular-nums">
                      {[day(w.date), w.allDay ? "" : formatInstantTime(w.start, settings.timeFormat), t(`workouts.locations.${w.location}`)].filter(Boolean).join(" · ")}
                    </span>
                  </button>
                  {status === "missed" && <StatusChip status={status} />}
                  {w.date <= today && (
                    <Button size="sm" icon={ClipboardCheck} onClick={() => editors.logWorkout({ plannedId: w.id })}>
                      {t("workouts.log")}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card
        title={t("workouts.history")}
        icon={Dumbbell}
        color={COLOR}
        action={
          <Button size="sm" icon={ClipboardCheck} onClick={() => editors.logWorkout({ free: true })}>
            {t("workouts.logFree")}
          </Button>
        }
      >
        {sessions.length === 0 ? (
          <EmptyState text={t("workouts.historyEmpty")} />
        ) : (
          <>
            <ul className="ui-rows -mx-3 grid grid-cols-1">
              {sessions.slice(0, limit).map((s) => {
                const volume = sessionVolume(s, byId);
                const sets = s.exercises.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0);
                const facts = [
                  day(s.date),
                  s.minutes === null ? "" : t("workouts.minutesShort", { n: s.minutes }),
                  sets === 0 ? "" : t("workouts.setsCount", { n: sets }),
                  volume === 0 ? "" : text.metric(volume, "volume"),
                  s.calories === null ? "" : t("workouts.kcal", { n: text.count(s.calories) }),
                ];
                return (
                  <li key={s.id}>
                    <button type="button" onClick={() => editors.openSession(s.id)} className="w-full cursor-pointer rounded-control px-3 py-2 text-left transition-[background-color] duration-150 ease-out hover:bg-surface-alt">
                      <span className="block truncate font-medium">{s.title}</span>
                      <span className="block text-xs text-ink-muted tabular-nums">{facts.filter(Boolean).join(" · ")}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {sessions.length > limit && (
              <Button variant="ghost" size="sm" className="mt-2" onClick={() => setLimit(limit + PAGE)}>
                {t("workouts.showMore")}
              </Button>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
