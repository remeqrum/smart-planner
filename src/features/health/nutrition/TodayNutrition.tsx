import { useTranslation } from "react-i18next";
import { useTargets } from "../../../data/useQuery";
import { sumNutrients } from "../../../lib/nutrition";
import { targetOn } from "../../../lib/nutritionStats";
import { ProgressBar } from "./NutrientBars";
import { useNutritionLog } from "./useNutritionLog";
import { useNutritionText } from "./useNutritionText";
import { WaterBar, WaterButtons } from "./WaterCard";

/** Calories, protein and water of the day. */
export function TodayNutrition({ today }: { today: string }) {
  const { t } = useTranslation();
  const text = useNutritionText();
  const { entries, water, burned } = useNutritionLog(today, today);
  const target = targetOn(useTargets(), today);
  const eaten = sumNutrients(entries);
  return (
    <div className="grid grid-cols-1 gap-3">
      <ProgressBar label={t("nutrition.calories")} value={eaten.calories} target={target && target.calories + (burned.get(today) ?? 0)} format={text.kcal} limit />
      <ProgressBar label={t("nutrition.nutrients.protein")} value={eaten.protein ?? 0} target={target?.protein ?? null} format={(v) => text.amount(v)} color="var(--color-chart-blocks)" />
      <WaterBar label={t("nutrition.water")} total={water.reduce((sum, e) => sum + e.amount, 0)} target={target?.water ?? null} />
      <div className="flex flex-wrap gap-2">
        <WaterButtons date={today} />
      </div>
      {!target && <p className="text-sm text-ink-muted">{t("nutrition.todayNoTarget")}</p>}
    </div>
  );
}
