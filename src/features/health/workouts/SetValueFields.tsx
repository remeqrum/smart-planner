import { useTranslation } from "react-i18next";
import { DurationInput, NumberInput } from "../../../components/ui/ParsedInput";
import { Select } from "../../../components/ui/fields";
import { toShown, toStored } from "../../../lib/units";
import { BANDS, type Band, type ExerciseType, type SetValues } from "../../../lib/workouts";
import { useHealthText } from "../useHealthText";

export type ValueField = keyof SetValues;

/** What is entered for each way of logging, in the order of the fields. */
export const FIELDS: Record<ExerciseType, readonly ValueField[]> = {
  weight: ["weight", "reps"],
  bodyweight: ["reps", "weight", "band"],
  time: ["seconds"],
  cardio: ["seconds", "distance"],
};

const MAX_REPS = 9999;

interface ValueInputProps {
  field: ValueField;
  type: ExerciseType;
  values: SetValues;
  onChange: (patch: Partial<SetValues>) => void;
  id?: string;
  /** Accessible name when there is no label for `id`. */
  label?: string;
  placeholder?: string;
  className?: string;
}

/** Name of a value with its unit, e.g. "Weight, kg". */
export function useFieldName() {
  const { t } = useTranslation();
  const { unit } = useHealthText();
  return (field: ValueField, type: ExerciseType): string => {
    if (field === "weight") return t(type === "bodyweight" ? "workouts.fields.addedWeight" : "workouts.fields.weight", { unit: unit("weight") });
    if (field === "distance") return t("workouts.fields.distance", { unit: unit("distance") });
    if (field === "seconds") return t(type === "cardio" ? "workouts.fields.minutes" : "workouts.fields.seconds");
    return t(`workouts.fields.${field}`);
  };
}

/** One value of a set: weight, reps, band, time or distance. */
export function ValueInput({ field, type, values, onChange, id, label, placeholder, className }: ValueInputProps) {
  const { t } = useTranslation();
  const { units } = useHealthText();
  const common = { id, "aria-label": label, className, placeholder };
  switch (field) {
    case "reps":
      return <NumberInput {...common} whole max={MAX_REPS} value={values.reps} onChange={(reps) => onChange({ reps })} />;
    case "weight":
    case "distance":
      return (
        <NumberInput
          {...common}
          max={9999}
          value={values[field] === null ? null : toShown(values[field], field, units)}
          onChange={(shown) => onChange({ [field]: shown === null ? null : toStored(shown, field, units) })}
        />
      );
    case "seconds":
      return <DurationInput {...common} plain={type === "cardio" ? "minutes" : "seconds"} value={values.seconds} onChange={(seconds) => onChange({ seconds })} />;
    case "band":
      return (
        <Select id={id} aria-label={label} className={`w-full ${className ?? ""}`} value={values.band ?? ""} onChange={(e) => onChange({ band: (e.target.value || null) as Band | null })}>
          <option value="">{t("workouts.bands.none")}</option>
          {BANDS.map((b) => (
            <option key={b} value={b}>
              {t(`workouts.bands.${b}`)}
            </option>
          ))}
        </Select>
      );
  }
}
