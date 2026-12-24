import { useTranslation } from "react-i18next";
import { useToast } from "../../../components/toast/ToastProvider";
import { targetsRepository } from "../../../data/targetsRepository";
import type { TargetValues } from "../../../lib/nutrition";
import type { Target } from "../../../lib/nutritionStats";

/** Saves a target from a day on. "Undo" brings back the one it replaced. */
export function useSetTarget() {
  const { t } = useTranslation();
  const toast = useToast();
  return async (date: string, values: TargetValues, source: Target["source"]) => {
    const find = async () => (await targetsRepository.listTargets()).find((x) => x.startDate === date);
    const before = await find();
    await targetsRepository.saveTarget(date, values, source);
    toast.show({
      message: t("nutrition.targetSaved"),
      actionLabel: t("common.undo"),
      onAction: async () => {
        if (before) return targetsRepository.saveTarget(date, before, before.source);
        const saved = await find();
        if (saved) await targetsRepository.removeTarget(saved.id);
      },
    });
  };
}
