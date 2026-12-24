import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { FoodEntry } from "../../../data/foodLogRepository";
import type { FoodPortion } from "../../../data/foodsRepository";
import { isActivityKey } from "../../../lib/activities";
import { formatTime } from "../../../lib/format";
import { MACROS, PORTION_KEYS, type FoodUnit, type Nutrient, type Nutrients } from "../../../lib/nutrition";
import { useSettings } from "../../../settings/SettingsProvider";

export type NutritionText = ReturnType<typeof useNutritionText>;

/** Calories, grams and portions in the language of the user. */
export function useNutritionText() {
  const { t } = useTranslation();
  const { language, timeFormat } = useSettings().settings;

  return useMemo(() => {
    const whole = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
    const tenths = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
    const hundredths = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });

    /** The smaller the amount, the more digits say something. */
    const number = (value: number, nutrient?: Nutrient) => (nutrient === "salt" ? hundredths : value < 10 ? tenths : whole).format(value);
    const kcal = (value: number) => t("nutrition.kcal", { n: whole.format(value) });
    const amount = (value: number, unit: FoodUnit = "g") => t(`nutrition.units.${unit}`, { n: number(value) });
    /** "12 g", or a dash when the value is not known. */
    const nutrient = (values: Nutrients, key: Nutrient) => {
      const value = values[key];
      return value === null ? "-" : t("nutrition.units.g", { n: number(value, key) });
    };

    /** Portions of the library are stored by their key. */
    const portionName = (name: string) => {
      const key = PORTION_KEYS.find((k) => k === name);
      return key ? t(`nutrition.portions.${key}`) : name;
    };
    const portion = (p: Pick<FoodPortion, "key" | "name">) => portionName(p.key ?? p.name);

    /** "2 × slice, 60 g" */
    const entryAmount = (e: Pick<FoodEntry, "amount" | "unit" | "portionName" | "portionAmount">) => {
      if (e.amount === null) return "";
      if (!e.portionAmount) return amount(e.amount, e.unit);
      return `${tenths.format(e.amount / e.portionAmount)} × ${portionName(e.portionName)}, ${amount(e.amount, e.unit)}`;
    };
    const entryName = (e: Pick<FoodEntry, "name">) => e.name || t("nutrition.quick");
    /** "P 12 · F 3 · C 40", without the values that are not known. */
    const macros = (values: Nutrients) => MACROS.flatMap((m) => (values[m] === null ? [] : `${t(`nutrition.short.${m}`)} ${number(values[m])}`)).join(" · ");
    const activity = (typeId: string, types: { id: string; name: string }[]) => (isActivityKey(typeId) ? t(`nutrition.activities.${typeId}`) : (types.find((x) => x.id === typeId)?.name ?? t("nutrition.activity")));

    /** HH:MM in the format of the user. */
    const time = (value: string) => formatTime(new Date(2000, 0, 1, Number(value.slice(0, 2)), Number(value.slice(3))), timeFormat);

    return { number, kcal, amount, nutrient, portion, entryAmount, entryName, macros, activity, time };
  }, [t, language, timeFormat]);
}
