import { useId, useState } from "react";
import { Info, Ruler, UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { Field, TextInput } from "../../../components/ui/fields";
import { NumberInput } from "../../../components/ui/ParsedInput";
import { onRadioGroupKeyDown } from "../../../components/ui/radioGroup";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { BODY_TYPES, bodyRepository } from "../../../data/bodyRepository";
import { targetsRepository, type StoredProfile } from "../../../data/targetsRepository";
import { useMeasurements, useMeasurementTypes } from "../../../data/useQuery";
import { ACTIVITY_LEVELS, ageOn, calculateTargets, DEFAULT_PACE, GOALS, HEIGHT_LIMITS, isHeight, PACES, SEXES, type ActivityLevel, type Goal, type NutritionProfile, type Sex } from "../../../lib/nutrition";
import { toShown, toStored } from "../../../lib/units";
import { useToday } from "../../../lib/useToday";
import { MeasureDialog } from "../body/MeasureDialog";
import { useHealthText } from "../useHealthText";
import { NutrientList } from "./NutrientList";
import { useSetTarget } from "./useSetTarget";
import { useWeights } from "./useNutritionLog";
import { useNutritionText } from "./useNutritionText";

interface Form {
  sex: Sex | null;
  birthDate: string;
  /** Undefined until it is typed: the last measurement is shown. */
  height?: number | null;
  activity: ActivityLevel;
  goal: Goal;
  pace: number;
}

const MIN_AGE = 14;
const MAX_AGE = 110;

/** What the target is computed from. Nothing changes until the result is applied. */
export function ProfileCard({ stored }: { stored: StoredProfile | null }) {
  const { t } = useTranslation();
  const setTarget = useSetTarget();
  const text = useNutritionText();
  const healthText = useHealthText();
  const today = useToday();
  const measurements = useMeasurements();
  const types = useMeasurementTypes();
  const weight = useWeights().at(-1)?.value ?? null;
  const [form, setForm] = useState<Form>(() => (stored ? { ...stored, height: undefined } : { sex: null, birthDate: "", activity: "sitting", goal: "maintain", pace: 0 }));
  const [weighing, setWeighing] = useState(false);
  const id = useId();
  const update = (patch: Partial<Form>) => setForm({ ...form, ...patch });

  const age = form.birthDate === "" ? null : ageOn(form.birthDate, today);
  const wrongAge = age !== null && (age < MIN_AGE || age > MAX_AGE);
  const measuredHeight = measurements.filter((m) => m.type === "height").at(-1)?.value ?? null;
  const height = form.height === undefined ? (measuredHeight ?? stored?.height ?? null) : form.height;
  const wrongHeight = height !== null && !isHeight(height);
  const { sex } = form;
  const profile: NutritionProfile | null = sex && age !== null && !wrongAge && height !== null && !wrongHeight ? { ...form, sex, height } : null;
  const result = profile && weight !== null ? calculateTargets(profile, weight, today) : null;

  const apply = async () => {
    if (!profile || !result) return;
    await targetsRepository.saveProfile(profile);
    if (profile.height !== measuredHeight) await bodyRepository.saveMeasurements(today, [{ type: "height", value: profile.height }]);
    await setTarget(today, result.values, "profile");
  };

  return (
    <Card title={t("nutrition.profile")} icon={UserRound} color="var(--color-section-health)">
      <div className="grid grid-cols-1 gap-5">
        <div>
          <p className="mb-1.5 text-sm font-semibold">{t("nutrition.sex")}</p>
          <SegmentedControl size="sm" label={t("nutrition.sex")} value={form.sex ?? ""} onChange={(value) => value !== "" && update({ sex: value })} options={SEXES.map((s) => ({ value: s as Sex | "", label: t(`nutrition.sexes.${s}`) }))} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("nutrition.birthDate")} htmlFor={`${id}-birth`} error={wrongAge ? t("nutrition.wrongAge", { min: MIN_AGE }) : undefined} errorId={`${id}-birth-error`}>
            <TextInput id={`${id}-birth`} type="date" max={today} value={form.birthDate} aria-invalid={wrongAge || undefined} aria-describedby={wrongAge ? `${id}-birth-error` : undefined} onChange={(e) => update({ birthDate: e.target.value })} />
          </Field>
          <Field label={`${t("nutrition.height")}, ${healthText.unit("length")}`} htmlFor={`${id}-height`} error={wrongHeight ? t("nutrition.wrongHeight") : undefined} errorId={`${id}-height-error`}>
            <NumberInput
              id={`${id}-height`}
              max={HEIGHT_LIMITS.max}
              value={height === null ? null : toShown(height, "length", healthText.units)}
              aria-invalid={wrongHeight || undefined}
              aria-describedby={wrongHeight ? `${id}-height-error` : undefined}
              onChange={(v) => update({ height: v === null ? null : toStored(v, "length", healthText.units) })}
            />
          </Field>
          <div className="grid content-start gap-1.5 sm:col-span-2">
            <span className="text-sm font-semibold">{t("body.types.weight")}</span>
            <div className="flex items-center gap-3">
              {weight !== null && <span className="font-semibold tabular-nums">{healthText.amount(weight, "weight")}</span>}
              <Button size="sm" icon={Ruler} onClick={() => setWeighing(true)}>
                {t("body.record")}
              </Button>
            </div>
          </div>
        </div>
        <div>
          <p id={`${id}-activity`} className="text-sm font-semibold">
            {t("nutrition.activityLevel")}
          </p>
          <p className="mb-2 text-sm text-ink-muted">{t("nutrition.activityLevelHint")}</p>
          <div role="radiogroup" aria-labelledby={`${id}-activity`} onKeyDown={onRadioGroupKeyDown} className="grid gap-2 sm:grid-cols-2">
            {ACTIVITY_LEVELS.map((level) => (
              <button key={level} type="button" role="radio" aria-checked={form.activity === level} tabIndex={form.activity === level ? 0 : -1} onClick={() => update({ activity: level })} className="ui-choice px-4 py-2 text-left">
                <span className="block text-sm">{t(`nutrition.levels.${level}`)}</span>
                <span className="ui-choice-hint block text-xs">{t(`nutrition.levelHints.${level}`)}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3">
          <p className="-mb-1.5 text-sm font-semibold">{t("nutrition.goal")}</p>
          <SegmentedControl size="sm" label={t("nutrition.goal")} value={form.goal} onChange={(goal) => update({ goal, pace: DEFAULT_PACE[goal] })} options={GOALS.map((g) => ({ value: g, label: t(`nutrition.goals.${g}`) }))} />
          {form.goal !== "maintain" && (
            <>
              <p className="-mb-1.5 text-sm font-semibold">{t("nutrition.pace")}</p>
              <SegmentedControl
                size="sm"
                label={t("nutrition.pace")}
                value={form.pace}
                onChange={(pace) => update({ pace })}
                options={PACES[form.goal].map((p) => ({ value: p as number, label: t("nutrition.perWeek", { value: healthText.amount(p, "weight") }) }))}
              />
            </>
          )}
        </div>

        {result ? (
          <section aria-live="polite" className="grid grid-cols-1 gap-3">
            <h3 className="ui-subheading text-sm font-bold">{t("nutrition.result")}</h3>
            <NutrientList values={result.values} />
            <p className="text-sm text-ink-muted tabular-nums">
              {t("nutrition.resultDetails", { bmr: text.kcal(result.bmr), expenditure: text.kcal(result.expenditure), water: text.amount(result.values.water ?? 0, "ml") })}
            </p>
            {result.limit && (
              <p className="flex items-start gap-2 text-sm font-semibold">
                <Info size={16} strokeWidth={2.4} aria-hidden="true" className="mt-0.5 shrink-0 text-info" />
                {t(`nutrition.limits.${result.limit}`)}
              </p>
            )}
            <Button variant="primary" className="justify-self-start" onClick={apply}>
              {t("nutrition.apply")}
            </Button>
          </section>
        ) : (
          <p className="ui-empty px-4 py-3 text-sm">{t(profile ? "nutrition.weightNeeded" : "nutrition.profileNeeded")}</p>
        )}
        <p className="text-sm text-ink-muted">{t("nutrition.disclaimer")}</p>
      </div>
      {weighing && <MeasureDialog types={[...BODY_TYPES.map((type) => ({ id: type as string, name: t(`body.types.${type}`) })), ...types]} measurements={measurements} onClose={() => setWeighing(false)} />}
    </Card>
  );
}
