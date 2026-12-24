import { ClipboardCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../../app/editors";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { programsRepository } from "../../../data/programsRepository";
import { useExercises, usePlannedWorkouts, useQuery, useSessions } from "../../../data/useQuery";
import { formatInstantTime } from "../../../lib/format";
import { workoutStatus, type WorkoutTemplate } from "../../../lib/workouts";
import { useSettings } from "../../../settings/SettingsProvider";
import { StatusChip } from "./StatusChip";

const NO_TEMPLATES: WorkoutTemplate[] = [];

/** The workouts of the day: planned ones, and those logged without a plan. */
export function TodayWorkout({ today }: { today: string }) {
  const { t } = useTranslation();
  const { timeFormat } = useSettings().settings;
  const editors = useEditors();
  const { byId } = useExercises();
  const planned = usePlannedWorkouts().filter((w) => w.date === today);
  const free = useSessions().filter((s) => s.date === today && s.plannedId === null);
  const templateIds = planned.flatMap((w) => w.templateId ?? []);
  const templates = useQuery(async () => (await Promise.all(templateIds.map((id) => programsRepository.getTemplate(id)))).flatMap((x) => x ?? []), NO_TEMPLATES, ["programs"], templateIds.join());

  if (planned.length + free.length === 0) return <EmptyState text={t("today.workoutEmpty")} />;
  const exercisesOf = (id: string | null) => templates.find((x) => x.id === id)?.exercises.flatMap((e) => byId.get(e.exerciseId)?.name ?? []).join(", ") ?? "";

  return (
    <ul className="-mx-3 grid grid-cols-1 gap-1">
      {planned.map((w) => (
        <li key={w.id} className="flex items-center gap-2 rounded-control pr-3 transition-[background-color] duration-150 ease-out hover:bg-surface-alt">
          <button type="button" onClick={() => editors.openWorkout(w.id)} className="min-w-0 flex-1 cursor-pointer rounded-control py-2 pl-3 text-left">
            <span className="block truncate font-medium">{w.title}</span>
            <span className="block text-xs text-ink-muted tabular-nums">{[w.allDay ? "" : formatInstantTime(w.start, timeFormat), t(`workouts.locations.${w.location}`)].filter(Boolean).join(" · ")}</span>
            <span className="line-clamp-2 text-xs text-ink-muted">{exercisesOf(w.templateId)}</span>
          </button>
          {w.sessionId ? (
            <StatusChip status={workoutStatus(w, today)} />
          ) : (
            <Button size="sm" icon={ClipboardCheck} onClick={() => editors.logWorkout({ plannedId: w.id })}>
              {t("workouts.log")}
            </Button>
          )}
        </li>
      ))}
      {free.map((s) => (
        <li key={s.id} className="flex items-center gap-2 rounded-control pr-3 transition-[background-color] duration-150 ease-out hover:bg-surface-alt">
          <button type="button" onClick={() => editors.openSession(s.id)} className="min-w-0 flex-1 cursor-pointer rounded-control py-2 pl-3 text-left">
            <span className="block truncate font-medium">{s.title}</span>
            <span className="block text-xs text-ink-muted">{t(`workouts.locations.${s.location}`)}</span>
          </button>
          <StatusChip status="done" />
        </li>
      ))}
    </ul>
  );
}
