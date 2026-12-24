import { useMemo, useState } from "react";
import { EyeOff, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../../app/editors";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { useExercises } from "../../../data/useQuery";
import { ExerciseFilters, useExerciseFilter } from "./ExerciseFilters";
import { ExerciseFormDialog } from "./ExerciseFormDialog";

/** The library: built-in exercises and the user's own ones. */
export function ExercisesView() {
  const { t } = useTranslation();
  const editors = useEditors();
  const { list } = useExercises();
  const [showHidden, setShowHidden] = useState(false);
  const [creating, setCreating] = useState(false);
  const hiddenCount = useMemo(() => list.filter((e) => e.hidden).length, [list]);
  const available = useMemo(() => list.filter((e) => !e.deleted && (showHidden || !e.hidden)), [list, showHidden]);
  const { filter, setFilter, found } = useExerciseFilter(available);

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <ExerciseFilters value={filter} onChange={setFilter} />
        </div>
        <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
          {t("workouts.newExercise")}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        <p aria-live="polite" className="text-ink-muted">
          {t("workouts.exercisesFound", { n: found.length })}
        </p>
        {hiddenCount > 0 && (
          <label className="flex cursor-pointer items-center gap-2 font-medium">
            <input type="checkbox" className="ui-checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
            {t("workouts.showHidden", { n: hiddenCount })}
          </label>
        )}
      </div>
      {found.length === 0 ? (
        <EmptyState text={t("workouts.exercisesNotFound")} />
      ) : (
        <ul aria-label={t("workouts.exercises")} className="ui-rows grid grid-cols-1 gap-2 lg:grid-cols-2 2xl:grid-cols-3">
          {found.map((e) => (
            <li key={e.id} className="[content-visibility:auto] [contain-intrinsic-size:auto_64px]">
              <button type="button" onClick={() => editors.openExercise(e.id)} className="ui-task-chip flex h-full w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left">
                <span className={`min-w-0 flex-1 ${e.hidden ? "opacity-60" : ""}`}>
                  <span className="block truncate font-medium">{e.name}</span>
                  <span className="block truncate text-xs text-ink-muted">{[...e.primary.map((m) => t(`workouts.muscles.${m}`)), ...e.equipment.map((q) => t(`workouts.equipment.${q}`))].join(" · ")}</span>
                </span>
                {e.hidden && <EyeOff size={16} strokeWidth={2.4} role="img" aria-label={t("workouts.hiddenMark")} className="shrink-0 text-ink-muted" />}
                {!e.builtin && <span className="ui-chip shrink-0 px-2 py-0.5 text-xs">{t("workouts.own")}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {creating && <ExerciseFormDialog onClose={() => setCreating(false)} />}
    </div>
  );
}
