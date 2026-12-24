import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Select } from "../../../components/ui/fields";
import type { Exercise } from "../../../data/exercisesRepository";
import { matchesQuery } from "../../../lib/search";
import { EQUIPMENT, MUSCLES, WORKOUT_LOCATIONS, type Equipment, type Muscle, type WorkoutLocation } from "../../../lib/workouts";

export interface ExerciseFilter {
  query: string;
  muscle: Muscle | "";
  equipment: Equipment | "";
  location: WorkoutLocation | "";
}

export const NO_FILTER: ExerciseFilter = { query: "", muscle: "", equipment: "", location: "" };

/** Exercises of a muscle group come first where it does the main work. */
export function filterExercises(exercises: Exercise[], f: ExerciseFilter): Exercise[] {
  const found = exercises.filter(
    (e) =>
      (f.muscle === "" || e.primary.includes(f.muscle) || e.secondary.includes(f.muscle)) &&
      (f.equipment === "" || e.equipment.includes(f.equipment)) &&
      (f.location === "" || e.location === "both" || e.location === f.location) &&
      (f.query.trim() === "" || matchesQuery(f.query, e.name, e.aliases)),
  );
  const { muscle } = f;
  return muscle === "" ? found : found.sort((a, b) => Number(b.primary.includes(muscle)) - Number(a.primary.includes(muscle)));
}

export function useExerciseFilter(exercises: Exercise[], initial: ExerciseFilter = NO_FILTER) {
  const [filter, setFilter] = useState(initial);
  const found = useMemo(() => filterExercises(exercises, filter), [exercises, filter]);
  return { filter, setFilter, found };
}

interface ExerciseFiltersProps {
  value: ExerciseFilter;
  onChange: (value: ExerciseFilter) => void;
  autoFocus?: boolean;
}

export function ExerciseFilters({ value, onChange, autoFocus }: ExerciseFiltersProps) {
  const { t } = useTranslation();
  const update = (patch: Partial<ExerciseFilter>) => onChange({ ...value, ...patch });
  return (
    <div className="flex flex-wrap gap-2">
      <div className="relative min-w-52 flex-[2]">
        <Search size={18} strokeWidth={2.4} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" />
        <input
          type="search"
          autoFocus={autoFocus}
          autoComplete="off"
          spellCheck={false}
          aria-label={t("workouts.findExercise")}
          placeholder={t("workouts.findExercise")}
          value={value.query}
          onChange={(e) => update({ query: e.target.value })}
          className="ui-input min-h-10 w-full py-1 pr-3 pl-10"
        />
      </div>
      <Select className="min-w-36 flex-1" aria-label={t("workouts.muscle")} value={value.muscle} onChange={(e) => update({ muscle: e.target.value as Muscle | "" })}>
        <option value="">{t("workouts.anyMuscle")}</option>
        {MUSCLES.map((m) => (
          <option key={m} value={m}>
            {t(`workouts.muscles.${m}`)}
          </option>
        ))}
      </Select>
      <Select className="min-w-46 flex-1" aria-label={t("workouts.equipmentTitle")} value={value.equipment} onChange={(e) => update({ equipment: e.target.value as Equipment | "" })}>
        <option value="">{t("workouts.anyEquipment")}</option>
        {EQUIPMENT.map((q) => (
          <option key={q} value={q}>
            {t(`workouts.equipment.${q}`)}
          </option>
        ))}
      </Select>
      <Select className="min-w-32 flex-1" aria-label={t("workouts.location")} value={value.location} onChange={(e) => update({ location: e.target.value as WorkoutLocation | "" })}>
        <option value="">{t("workouts.anyLocation")}</option>
        {WORKOUT_LOCATIONS.map((l) => (
          <option key={l} value={l}>
            {t(`workouts.locations.${l}`)}
          </option>
        ))}
      </Select>
    </div>
  );
}
