import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import type { Exercise } from "../../../data/exercisesRepository";
import { useExercises } from "../../../data/useQuery";
import type { WorkoutLocation } from "../../../lib/workouts";
import { ExerciseFormDialog } from "./ExerciseFormDialog";
import { ExerciseFilters, NO_FILTER, useExerciseFilter } from "./ExerciseFilters";

interface ExercisePickerProps {
  /** Shows what can be done there first. */
  location?: WorkoutLocation;
  onPick: (exercises: Exercise[]) => void;
  onClose: () => void;
}

/** Chooses one or several exercises from the library. */
export function ExercisePicker({ location, onPick, onClose }: ExercisePickerProps) {
  const { t } = useTranslation();
  const { list, byId } = useExercises();
  const [picked, setPicked] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const available = useMemo(() => list.filter((e) => !e.hidden && !e.deleted), [list]);
  const { filter, setFilter, found } = useExerciseFilter(available, { ...NO_FILTER, location: location ?? "" });

  const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id]);
  const add = () => {
    onPick(picked.flatMap((id) => byId.get(id) ?? []));
    onClose();
  };

  return (
    <Dialog
      title={t("workouts.addExercises")}
      width="lg"
      onClose={onClose}
      onSubmit={() => {
        if (picked.length > 0) add();
      }}
      footer={
        <>
          <Button variant="ghost" icon={Plus} onClick={() => setCreating(true)}>
            {t("workouts.newExercise")}
          </Button>
          <span className="flex-1" />
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary" disabled={picked.length === 0}>
            {picked.length > 1 ? t("workouts.addCount", { n: picked.length }) : t("common.add")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3">
        <ExerciseFilters value={filter} onChange={setFilter} autoFocus />
        {found.length === 0 ? (
          <EmptyState text={t("workouts.exercisesNotFound")} />
        ) : (
          <ul aria-label={t("workouts.exercises")} className="grid h-[46vh] content-start gap-0.5 overflow-y-auto">
            {found.map((e) => (
              <li key={e.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-control px-3 py-2 hover:bg-surface-alt has-checked:bg-surface-alt">
                  <input type="checkbox" className="ui-checkbox" checked={picked.includes(e.id)} onChange={() => toggle(e.id)} />
                  <span className="min-w-0">
                    <span className="block font-medium">{e.name}</span>
                    <span className="block text-xs text-ink-muted">{[...e.primary.map((m) => t(`workouts.muscles.${m}`)), ...e.equipment.map((q) => t(`workouts.equipment.${q}`))].join(" · ")}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
      {creating && <ExerciseFormDialog onSaved={(id) => setPicked([...picked, id])} onClose={() => setCreating(false)} />}
    </Dialog>
  );
}
