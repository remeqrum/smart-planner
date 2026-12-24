import { useTranslation } from "react-i18next";
import { NUTRIENTS, type Nutrients } from "../../../lib/nutrition";
import { useNutritionText } from "./useNutritionText";

/** Calories and nutrients of a portion or of 100 g. */
export function NutrientList({ values }: { values: Nutrients }) {
  const { t } = useTranslation();
  const text = useNutritionText();
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 ui-note rounded-control bg-surface-alt px-4 py-3 tabular-nums">
      <p className="ui-number text-2xl font-extrabold">{text.kcal(values.calories)}</p>
      <dl className="grid min-w-64 flex-1 grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-x-5 gap-y-1 text-sm">
        {NUTRIENTS.map((n) => (
          <div key={n} className="flex items-baseline gap-2">
            <dt className="text-ink-muted">{t(`nutrition.nutrients.${n}`)}</dt>
            <dd className="font-semibold">{text.nutrient(values, n)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
