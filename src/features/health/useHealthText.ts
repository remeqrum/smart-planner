import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { formatDuration } from "../../lib/duration";
import { toShown, toStored, type Quantity } from "../../lib/units";
import type { ExerciseType, SetValues, TemplateExercise } from "../../lib/workouts";
import type { Metric } from "../../lib/workoutStats";
import type { Suggestion } from "../../lib/workoutLog";
import { useSettings } from "../../settings/SettingsProvider";

export type HealthText = ReturnType<typeof useHealthText>;

/** Weights, distances, sets and plans in the units and the language of the user. */
export function useHealthText() {
  const { t } = useTranslation();
  const { units, language } = useSettings().settings;

  return useMemo(() => {
    const number = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
    const rounded = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
    const unit = (quantity: Quantity) => t(`units.${units}.${quantity}`);
    const amount = (value: number, quantity: Quantity) => `${number.format(toShown(value, quantity, units))} ${unit(quantity)}`;
    const count = (n: number) => number.format(n);
    const signed = new Intl.NumberFormat(language, { signDisplay: "exceptZero", maximumFractionDigits: 1 });
    /** Change of the body weight, "-0.8 kg". */
    const signedWeight = (kg: number) => `${signed.format(toShown(kg, "weight", units))} ${unit("weight")}`;

    /** Weight or band of a set, "" when there is neither. */
    const load = (v: SetValues, type: ExerciseType) =>
      [v.weight ? `${type === "bodyweight" ? "+" : ""}${amount(v.weight, "weight")}` : "", type === "bodyweight" && v.band ? t(`workouts.bandText.${v.band}`) : ""].filter(Boolean).join(", ");

    const effort = (v: SetValues) => [v.distance === null ? "" : amount(v.distance, "distance"), v.seconds === null ? "" : formatDuration(v.seconds)].filter(Boolean).join(" / ");

    /** "60 kg × 8, 8, 7" or "0:45, 0:40". */
    const sets = (list: SetValues[], type: ExerciseType): string => {
      if (type === "time" || type === "cardio") return list.map(effort).filter(Boolean).join(", ");
      const groups: { load: string; reps: string[] }[] = [];
      for (const s of list) {
        const text = load(s, type);
        const reps = s.reps === null ? "?" : String(s.reps);
        const group = groups.at(-1);
        if (group?.load === text) group.reps.push(reps);
        else groups.push({ load: text, reps: [reps] });
      }
      return groups.map((g) => (g.load ? `${g.load} × ${g.reps.join(", ")}` : t("workouts.repsList", { list: g.reps.join(", ") }))).join("; ");
    };

    /** "3 × 8, 60 kg" */
    const plan = (e: Pick<TemplateExercise, "sets"> & SetValues, type: ExerciseType): string => {
      const target = type === "weight" || type === "bodyweight" ? (e.reps === null ? "" : String(e.reps)) : effort(e);
      const first = target === "" ? t("workouts.setsCount", { n: e.sets }) : e.sets === 1 && type !== "weight" && type !== "bodyweight" ? target : `${e.sets} × ${target}`;
      return [first, load(e, type)].filter(Boolean).join(", ");
    };

    const suggestion = (s: Suggestion): string => {
      if (s.weight) return amount(s.weight, "weight");
      if (s.reps) return t("workouts.repsList", { list: s.reps });
      if (s.distance) return amount(s.distance, "distance");
      return formatDuration(s.seconds ?? 0);
    };

    /** Value of a metric in the units of the user: weight, reps, distance, seconds, seconds per distance or distance per hour. */
    const metricShown = (value: number, kind: Metric): number => {
      switch (kind) {
        case "maxWeight":
        case "oneRepMax":
        case "volume":
          return toShown(value, "weight", units);
        case "distance":
          return toShown(value, "distance", units);
        case "pace":
          return value * toStored(1, "distance", units);
        case "speed":
          return toShown(value * 3600, "distance", units);
        default:
          return value;
      }
    };

    /** Text for a value from `metricShown`. */
    const metricText = (shown: number, kind: Metric): string => {
      switch (kind) {
        case "maxWeight":
        case "oneRepMax":
          return `${number.format(shown)} ${unit("weight")}`;
        case "volume":
          return `${rounded.format(shown)} ${unit("weight")}`;
        case "reps":
        case "totalReps":
          return number.format(shown);
        case "longest":
        case "time":
          return formatDuration(shown);
        case "distance":
          return `${number.format(shown)} ${unit("distance")}`;
        case "pace":
          return t("workouts.perDistance", { value: formatDuration(shown), unit: unit("distance") });
        case "speed":
          return t("workouts.perHour", { value: number.format(shown), unit: unit("distance") });
      }
    };

    const metric = (value: number, kind: Metric) => metricText(metricShown(value, kind), kind);

    return { unit, amount, count, signedWeight, sets, plan, suggestion, metric, metricShown, metricText, units };
  }, [t, units, language]);
}
