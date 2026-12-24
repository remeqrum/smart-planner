import { useMemo } from "react";
import type { ProgressionSteps } from "../../../lib/workoutLog";
import { useSettings } from "../../../settings/SettingsProvider";

export function useProgressionSteps(): ProgressionSteps {
  const { progressionWeight: weight, progressionReps: reps, progressionPercent: percent } = useSettings().settings;
  return useMemo(() => ({ weight, reps, percent }), [weight, reps, percent]);
}
