import { useId, useState } from "react";
import { Plus, TriangleAlert, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, IconButton } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field, Select, TextInput } from "../../../components/ui/fields";
import { NumberInput } from "../../../components/ui/ParsedInput";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { foodsRepository, type Food, type FoodInput, type FoodPortion } from "../../../data/foodsRepository";
import { newId } from "../../../data/records";
import { energyOf, FOOD_GROUPS, MACROS, NO_NUTRIENTS, NUTRIENTS, type FoodGroup, type Nutrients } from "../../../lib/nutrition";
import { useNutritionText } from "./useNutritionText";

type Values = Record<keyof Nutrients, number | null>;
interface Form {
  input: Omit<FoodInput, "per100"> & { per100: Values };
  /** Portions the user added; a new one may have no amount yet. */
  portions: (Omit<FoodPortion, "amount"> & { amount: number | null })[];
}

interface FoodFormDialogProps {
  /** Omit to create one. */
  food?: Food;
  initialName?: string;
  onSaved?: (id: string) => void;
  onClose: () => void;
}

/** 100 g cannot have more than that. */
const MAX_CALORIES = 950;

function initialForm(food: Food | undefined, name: string): Form {
  if (!food) return { input: { name, group: "other", unit: "g", per100: { ...NO_NUTRIENTS, calories: null } }, portions: [] };
  const { name: foodName, group, unit, per100, portions } = food;
  return { input: { name: foodName, group, unit, per100 }, portions: portions.filter((p) => p.key === null) };
}

/** A food as it is on the label: values for 100 g or 100 ml, and its portions. */
export function FoodFormDialog({ food, initialName = "", onSaved, onClose }: FoodFormDialogProps) {
  const { t } = useTranslation();
  const text = useNutritionText();
  const [initial] = useState(() => initialForm(food, initialName));
  const [form, setForm] = useState(initial);
  const [showErrors, setShowErrors] = useState(false);
  const id = useId();
  const { input, portions } = form;
  const update = (patch: Partial<Form["input"]>) => setForm({ ...form, input: { ...input, ...patch } });
  const setPortion = (portionId: string, patch: Partial<Form["portions"][number]>) => setForm({ ...form, portions: portions.map((p) => (p.id === portionId ? { ...p, ...patch } : p)) });

  const inputChanged = JSON.stringify(input) !== JSON.stringify(initial.input);
  const dirty = inputChanged || JSON.stringify(portions) !== JSON.stringify(initial.portions);
  const noName = input.name.trim() === "";
  const { calories } = input.per100;
  const values: Nutrients = { ...input.per100, calories: calories ?? 0 };
  const library = food?.portions.filter((p) => p.key !== null) ?? [];
  const parts = MACROS.reduce((sum, m) => sum + (values[m] ?? 0), 0);
  const energy = energyOf(values);
  const allMacros = MACROS.every((m) => values[m] !== null);
  const problem = parts > 105 ? t("nutrition.tooManyMacros") : allMacros && calories !== null && Math.abs(energy - calories) > Math.max(30, calories * 0.25) ? t("nutrition.energyMismatch", { value: text.kcal(energy) }) : "";

  // An empty line is ignored, a half filled one is a mistake.
  const unfinished = portions.find((p) => (p.name.trim() === "") !== !p.amount);

  const save = async () => {
    if (noName || calories === null || unfinished) {
      setShowErrors(true);
      document.getElementById(noName ? `${id}-name` : calories === null ? `${id}-calories` : `${unfinished!.id}-${unfinished!.amount ? "name" : "amount"}`)?.focus();
      return;
    }
    const foodId = food?.id ?? newId();
    const filled = portions.flatMap((p) => (p.name.trim() && p.amount ? [{ ...p, amount: p.amount }] : []));
    // An untouched built-in food must stay as it is in the library, in both languages.
    if (!food || dirty) await foodsRepository.save(foodId, food?.builtin && !food.changed && !inputChanged ? null : { ...input, per100: values }, filled, food?.hidden);
    onSaved?.(foodId);
    onClose();
  };

  return (
    <Dialog
      title={t(food ? "nutrition.editFood" : "nutrition.newFood")}
      width="lg"
      onClose={onClose}
      onSubmit={save}
      dirty={dirty}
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
        <div className="grid gap-4 sm:grid-cols-[1fr_14rem]">
          <Field label={t("common.name")} htmlFor={`${id}-name`} error={showErrors && noName ? t("common.nameRequired") : undefined} errorId={`${id}-name-error`}>
            <TextInput id={`${id}-name`} name="food-name" autoFocus value={input.name} aria-invalid={showErrors && noName} aria-describedby={showErrors && noName ? `${id}-name-error` : undefined} onChange={(e) => update({ name: e.target.value })} />
          </Field>
          <Field label={t("nutrition.group")} htmlFor={`${id}-group`}>
            <Select id={`${id}-group`} value={input.group} onChange={(e) => update({ group: e.target.value as FoodGroup })}>
              {FOOD_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {t(`nutrition.groups.${g}`)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <fieldset className="grid grid-cols-1 gap-3">
          <legend className="ui-subheading mb-1.5 text-sm font-bold">{t("nutrition.valuesFor")}</legend>
          <SegmentedControl
            size="sm"
            label={t("nutrition.valuesFor")}
            value={input.unit}
            onChange={(unit) => update({ unit })}
            options={[
              { value: "g", label: t("nutrition.units.g", { n: 100 }) },
              { value: "ml", label: t("nutrition.units.ml", { n: 100 }) },
            ]}
          />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Field label={t("nutrition.caloriesLabel")} htmlFor={`${id}-calories`} error={showErrors && calories === null ? t("nutrition.caloriesRequired") : undefined} errorId={`${id}-calories-error`}>
              <NumberInput
                id={`${id}-calories`}
                max={MAX_CALORIES}
                value={calories}
                aria-invalid={(showErrors && calories === null) || undefined}
                aria-describedby={showErrors && calories === null ? `${id}-calories-error` : undefined}
                onChange={(v) => update({ per100: { ...input.per100, calories: v } })}
              />
            </Field>
            {NUTRIENTS.map((n) => (
              <Field key={n} label={t("nutrition.grams", { name: t(`nutrition.nutrients.${n}`) })} htmlFor={`${id}-${n}`}>
                <NumberInput id={`${id}-${n}`} max={100} value={input.per100[n]} onChange={(v) => update({ per100: { ...input.per100, [n]: v } })} />
              </Field>
            ))}
          </div>
          <p className="text-sm text-ink-muted">{t("nutrition.valuesHint")}</p>
          {problem && (
            <p role="status" className="flex items-start gap-2 text-sm font-semibold">
              <TriangleAlert size={16} strokeWidth={2.4} aria-hidden="true" className="mt-0.5 shrink-0 text-danger" />
              {problem}
            </p>
          )}
        </fieldset>
        <fieldset className="grid grid-cols-1 gap-2">
          <legend className="ui-subheading mb-1.5 text-sm font-bold">{t("nutrition.portionsTitle")}</legend>
          {library.length > 0 && (
            <ul aria-label={t("nutrition.libraryPortions")} className="flex flex-wrap gap-2">
              {library.map((p) => (
                <li key={p.id} className="ui-chip px-3 py-1 text-sm">
                  {`${text.portion(p)}: ${text.amount(p.amount, input.unit)}`}
                </li>
              ))}
            </ul>
          )}
          {portions.map((p, i) => (
            <div key={p.id} className="flex items-center gap-2">
              <TextInput id={`${p.id}-name`} className="flex-1" aria-label={t("nutrition.portionName", { n: i + 1 })} placeholder={t("nutrition.portionPlaceholder")} value={p.name} onChange={(e) => setPortion(p.id, { name: e.target.value })} />
              <span className="w-24">
                <NumberInput id={`${p.id}-amount`} aria-label={t("nutrition.portionAmount", { n: i + 1, unit: t(`nutrition.unitShort.${input.unit}`) })} max={20_000} value={p.amount} onChange={(amount) => setPortion(p.id, { amount })} />
              </span>
              <span className="text-sm text-ink-muted">{t(`nutrition.unitShort.${input.unit}`)}</span>
              <IconButton icon={X} label={t("nutrition.removePortion", { n: i + 1 })} onClick={() => setForm({ ...form, portions: portions.filter((x) => x.id !== p.id) })} />
            </div>
          ))}
          {showErrors && unfinished && (
            <p role="alert" className="text-sm font-semibold text-danger">
              {t("nutrition.portionUnfinished")}
            </p>
          )}
          <Button size="sm" icon={Plus} className="justify-self-start" onClick={() => setForm({ ...form, portions: [...portions, { id: newId(), key: null, name: "", amount: null }] })}>
            {t("nutrition.addPortion")}
          </Button>
        </fieldset>
      </div>
    </Dialog>
  );
}
