import { useId } from "react";
import { HeartPulse } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card } from "../../components/ui/Card";
import { Field } from "../../components/ui/fields";
import { NumberInput } from "../../components/ui/ParsedInput";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { toShown, toStored, UNIT_SYSTEMS, type UnitSystem } from "../../lib/units";
import { NUMBER_LIMITS, WATER_LIMITS, type AppSettings } from "../../settings/model";
import { useSettings } from "../../settings/SettingsProvider";
import { WEIGHT_STEPS } from "../../settings/systemDefaults";

interface HealthCardProps {
  save: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
}

/** Units, how workouts progress and the buttons for water. */
export function HealthCard({ save }: HealthCardProps) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const { units } = settings;
  const id = useId();

  const changeUnits = (next: UnitSystem) => {
    // Plates come in round pounds or kilograms, so an untouched step switches too.
    if (settings.progressionWeight === WEIGHT_STEPS[units]) save("progressionWeight", WEIGHT_STEPS[next]);
    save("units", next);
  };
  const saveNumber = (key: keyof typeof NUMBER_LIMITS, value: number | null) => {
    const [min, max] = NUMBER_LIMITS[key];
    if (value !== null && value >= min && value <= max) save(key, value);
  };

  const saveWater = (index: number, value: number | null) => {
    if (value !== null && value >= WATER_LIMITS[0] && value <= WATER_LIMITS[1]) save("waterAmounts", settings.waterAmounts.map((old, i) => (i === index ? value : old)));
  };

  return (
    <Card title={t("settings.health")} icon={HeartPulse} color="var(--color-section-settings)">
      <div className="grid gap-5">
        <div>
          <p className="mb-2 text-sm font-semibold">{t("settings.units")}</p>
          <SegmentedControl label={t("settings.units")} value={units} onChange={changeUnits} options={UNIT_SYSTEMS.map((u) => ({ value: u, label: t(`settings.unitSystems.${u}`) }))} />
        </div>
        <fieldset>
          <legend className="ui-subheading text-sm font-bold">{t("settings.progression")}</legend>
          <p className="mb-3 text-sm text-ink-muted">{t("settings.progressionHint")}</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("settings.progressionWeight", { unit: t(`units.${units}.weight`) })} htmlFor={`${id}-weight`}>
              <NumberInput
                id={`${id}-weight`}
                max={toShown(NUMBER_LIMITS.progressionWeight[1], "weight", units)}
                value={toShown(settings.progressionWeight, "weight", units)}
                onChange={(v) => saveNumber("progressionWeight", v === null ? null : toStored(v, "weight", units))}
              />
            </Field>
            <Field label={t("settings.progressionReps")} htmlFor={`${id}-reps`}>
              <NumberInput id={`${id}-reps`} whole max={NUMBER_LIMITS.progressionReps[1]} value={settings.progressionReps} onChange={(v) => saveNumber("progressionReps", v)} />
            </Field>
            <Field label={t("settings.progressionPercent")} htmlFor={`${id}-percent`}>
              <NumberInput id={`${id}-percent`} max={NUMBER_LIMITS.progressionPercent[1]} value={settings.progressionPercent} onChange={(v) => saveNumber("progressionPercent", v)} />
            </Field>
          </div>
        </fieldset>
        <Field label={t("settings.muscleIdleDays")} htmlFor={`${id}-idle`}>
          <NumberInput id={`${id}-idle`} whole className="max-w-32" max={NUMBER_LIMITS.muscleIdleDays[1]} value={settings.muscleIdleDays} onChange={(v) => saveNumber("muscleIdleDays", v)} />
        </Field>
        <fieldset>
          <legend className="ui-subheading text-sm font-bold">{t("settings.water")}</legend>
          <p className="mb-3 text-sm text-ink-muted">{t("settings.waterHint")}</p>
          <div className="flex gap-3">
            {settings.waterAmounts.map((amount, i) => (
              <span key={i} className="w-24">
                <NumberInput whole aria-label={t("settings.waterButton", { n: i + 1 })} max={WATER_LIMITS[1]} value={amount} onChange={(v) => saveWater(i, v)} />
              </span>
            ))}
          </div>
        </fieldset>
      </div>
    </Card>
  );
}
