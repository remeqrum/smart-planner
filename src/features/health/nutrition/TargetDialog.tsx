import { useId, useState } from "react";
import { Calculator, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field, TextInput } from "../../../components/ui/fields";
import { NumberInput } from "../../../components/ui/ParsedInput";
import { targetsRepository } from "../../../data/targetsRepository";
import { baseExpenditure, basalRate, calorieWarnings, MACROS, NO_NUTRIENTS, NUTRIENTS, withCalories, type NutritionProfile, type TargetValues } from "../../../lib/nutrition";
import type { Target } from "../../../lib/nutritionStats";
import { todayDate } from "../../../lib/time";
import { useWeights } from "./useNutritionLog";
import { useNutritionText } from "./useNutritionText";

interface TargetDialogProps {
  /** A target of the history. Omit for a new one from today on. */
  target?: Target;
  current: Target | null;
  profile: NutritionProfile | null;
  onClose: () => void;
}

type Form = Omit<TargetValues, "calories"> & { calories: number | null };

const valuesOf = ({ calories, protein, fat, carbs, fiber, sugar, salt, water }: TargetValues): Form => ({ calories, protein, fat, carbs, fiber, sugar, salt, water });
const EMPTY: Form = { ...NO_NUTRIENTS, calories: null, water: null };

/** Targets by hand. Too low calories are possible, but not without a warning. */
export function TargetDialog({ target, current, profile, onClose }: TargetDialogProps) {
  const { t } = useTranslation();
  const text = useNutritionText();
  const weights = useWeights();
  const base = target ?? current;
  const [initial] = useState<Form>(() => (base ? valuesOf(base) : EMPTY));
  const [form, setForm] = useState(initial);
  const [initialDate] = useState(() => target?.startDate ?? todayDate());
  const [date, setDate] = useState(initialDate);
  const [showErrors, setShowErrors] = useState(false);
  const id = useId();

  const { calories } = form;
  const weight = (weights.filter((w) => w.date <= date).at(-1) ?? weights[0])?.value;
  const facts = profile && weight ? { bmr: basalRate(profile, weight, date), expenditure: baseExpenditure(profile, weight, date) } : null;
  const warnings = facts && calories ? calorieWarnings(calories, facts.bmr, facts.expenditure) : [];
  const macroCalories = MACROS.reduce((sum, m) => sum + (form[m] ?? 0) * (m === "fat" ? 9 : 4), 0);
  const mismatch = calories !== null && MACROS.every((m) => form[m] !== null) && Math.abs(macroCalories - calories) > Math.max(50, calories * 0.05);

  const save = async () => {
    if (!calories) {
      setShowErrors(true);
      document.getElementById(`${id}-calories`)?.focus();
      return;
    }
    await targetsRepository.saveTarget(date, { ...form, calories }, "manual");
    onClose();
  };

  return (
    <Dialog
      title={t("nutrition.targetTitle")}
      onClose={onClose}
      onSubmit={save}
      dirty={date !== initialDate || JSON.stringify(form) !== JSON.stringify(initial)}
      footer={
        <>
          <span className="flex-1" />
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary">
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <div className="grid grid-cols-2 gap-4">
          <Field label={t("nutrition.caloriesLabel")} htmlFor={`${id}-calories`} error={showErrors && !calories ? t("nutrition.caloriesRequired") : undefined} errorId={`${id}-error`}>
            <NumberInput id={`${id}-calories`} autoFocus max={15_000} value={calories} aria-invalid={(showErrors && !calories) || undefined} aria-describedby={showErrors && !calories ? `${id}-error` : `${id}-warnings`} onChange={(v) => setForm({ ...form, calories: v })} />
          </Field>
          <Field label={t("nutrition.validFrom")} htmlFor={`${id}-date`}>
            {/* The day is what tells the targets of the history apart. */}
            <TextInput id={`${id}-date`} type="date" required disabled={target !== undefined} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </Field>
        </div>
        <div id={`${id}-warnings`} role="status" className="grid grid-cols-1 gap-2 empty:hidden">
          {facts &&
            warnings.map((w) => (
              <p key={w} className="flex items-start gap-2 ui-note rounded-control bg-surface-alt p-3 text-sm font-semibold">
                <TriangleAlert size={16} strokeWidth={2.4} aria-hidden="true" className="mt-0.5 shrink-0 text-danger" />
                {t(`nutrition.warnings.${w}`, { value: text.kcal(w === "bmr" ? facts.bmr : facts.expenditure) })}
              </p>
            ))}
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {NUTRIENTS.map((n) => (
            <Field key={n} label={t("nutrition.grams", { name: t(`nutrition.nutrients.${n}`) })} htmlFor={`${id}-${n}`}>
              <NumberInput id={`${id}-${n}`} max={2000} placeholder={t("nutrition.noLimit")} value={form[n]} onChange={(v) => setForm({ ...form, [n]: v })} />
            </Field>
          ))}
          <Field label={`${t("nutrition.water")}, ${t("nutrition.unitShort.ml")}`} htmlFor={`${id}-water`}>
            <NumberInput id={`${id}-water`} max={20_000} placeholder={t("nutrition.noLimit")} value={form.water} onChange={(water) => setForm({ ...form, water })} />
          </Field>
        </div>
        {mismatch && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 text-sm">{t("nutrition.macrosMismatch", { value: text.kcal(macroCalories) })}</p>
            <Button size="sm" icon={Calculator} onClick={() => setForm(withCalories({ ...form, calories: initial.calories ?? calories }, calories))}>
              {t("nutrition.fitMacros")}
            </Button>
          </div>
        )}
        <p className="text-sm text-ink-muted">{t("nutrition.targetHint")}</p>
      </div>
    </Dialog>
  );
}
