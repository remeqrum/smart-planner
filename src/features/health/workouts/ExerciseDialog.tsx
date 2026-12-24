import { useMemo, useState } from "react";
import { Eye, EyeOff, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { exercisesRepository } from "../../../data/exercisesRepository";
import { useExercises, useSessions } from "../../../data/useQuery";
import { formatDateString } from "../../../lib/format";
import { useSettings } from "../../../settings/SettingsProvider";
import { useHealthText } from "../useHealthText";
import { ExerciseFormDialog } from "./ExerciseFormDialog";

const RECENT = 5;

/** What an exercise is and how it went the last times. */
export function ExerciseDialog({ exerciseId, onClose }: { exerciseId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const toast = useToast();
  const text = useHealthText();
  const exercise = useExercises().byId.get(exerciseId);
  const sessions = useSessions();
  const [editing, setEditing] = useState(false);

  const recent = useMemo(
    () =>
      sessions
        .flatMap((s) => {
          const sets = s.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets.filter((x) => x.done));
          return sets.length > 0 ? [{ id: s.id, date: s.date, sets }] : [];
        })
        .slice(0, RECENT),
    [sessions, exerciseId],
  );
  if (!exercise) return null;

  const remove = async () => {
    await exercisesRepository.remove(exercise.id);
    toast.deleted(t("workouts.exerciseDeleted"), () => exercisesRepository.restore(exercise.id));
    onClose();
  };
  const toggleHidden = async () => {
    await exercisesRepository.setHidden(exercise, !exercise.hidden);
    if (!exercise.hidden) {
      toast.show({ message: t("workouts.exerciseHidden"), actionLabel: t("common.undo"), onAction: () => exercisesRepository.setHidden({ ...exercise, hidden: true }, false) });
      onClose();
    }
  };

  const facts = [
    [t("workouts.type"), t(`workouts.types.${exercise.type}`)],
    [t("workouts.primary"), exercise.primary.map((m) => t(`workouts.muscles.${m}`)).join(", ")],
    [t("workouts.secondary"), exercise.secondary.map((m) => t(`workouts.muscles.${m}`)).join(", ")],
    [t("workouts.equipmentTitle"), exercise.equipment.map((q) => t(`workouts.equipment.${q}`)).join(", ")],
    [t("workouts.location"), t(`workouts.locations.${exercise.location}`)],
  ].filter(([, value]) => value !== "");

  return (
    <Dialog
      title={exercise.name}
      onClose={onClose}
      footer={
        exercise.deleted ? undefined : (
          <>
            {exercise.builtin ? (
              <Button icon={exercise.hidden ? Eye : EyeOff} onClick={toggleHidden}>
                {t(exercise.hidden ? "workouts.show" : "workouts.hide")}
              </Button>
            ) : (
              <Button variant="danger" icon={Trash2} onClick={remove}>
                {t("common.delete")}
              </Button>
            )}
            <span className="flex-1" />
            {exercise.changed && (
              <Button variant="ghost" icon={RotateCcw} onClick={() => exercisesRepository.reset(exercise)}>
                {t("workouts.resetExercise")}
              </Button>
            )}
            <Button icon={Pencil} onClick={() => setEditing(true)}>
              {t("workouts.edit")}
            </Button>
          </>
        )
      }
    >
      <div className="grid grid-cols-1 gap-4">
        {exercise.description && <p>{exercise.description}</p>}
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {facts.map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="text-ink-muted">{name}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <section>
          <h3 className="ui-subheading mb-2 text-sm font-bold">{t("workouts.recentResults")}</h3>
          {recent.length === 0 ? (
            <EmptyState text={t("workouts.noResults")} />
          ) : (
            <ul className="grid gap-1 text-sm tabular-nums">
              {recent.map((r) => (
                <li key={r.id} className="flex gap-4">
                  <span className="shrink-0 text-ink-muted">{formatDateString(r.date, settings.dateFormat)}</span>
                  <span>{text.sets(r.sets, exercise.type)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {editing && <ExerciseFormDialog exercise={exercise} onClose={() => setEditing(false)} />}
    </Dialog>
  );
}
