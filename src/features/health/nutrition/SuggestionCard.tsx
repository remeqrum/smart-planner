import { useMemo } from "react";
import { Check, Scale, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { targetsRepository } from "../../../data/targetsRepository";
import { useNutritionProfile, useTargets } from "../../../data/useQuery";
import { withCalories } from "../../../lib/nutrition";
import { ADAPTIVE, adaptiveEstimate, suggestionDue, targetOn } from "../../../lib/nutritionStats";
import { addDays } from "../../../lib/time";
import { useToday } from "../../../lib/useToday";
import { useHealthText } from "../useHealthText";
import { useSetTarget } from "./useSetTarget";
import { useNutritionLog, useWeights } from "./useNutritionLog";
import { useNutritionText } from "./useNutritionText";

/**
 * A target from what was really eaten and how the weight changed. In the log it only appears when there is
 * something to decide; with `always` it also says what is still missing.
 */
export function SuggestionCard({ always = false }: { always?: boolean }) {
  const { t } = useTranslation();
  const toast = useToast();
  const setTarget = useSetTarget();
  const text = useNutritionText();
  const healthText = useHealthText();
  const today = useToday();
  const profile = useNutritionProfile();
  const targets = useTargets();
  const weights = useWeights();
  const { days, burned } = useNutritionLog(addDays(today, -ADAPTIVE.days), today);
  const target = targetOn(targets, today);
  const estimate = useMemo(() => (profile ? adaptiveEstimate({ today, profile, days, burned, weights }) : null), [today, profile, days, burned, weights]);

  if (profile === undefined) return null;
  const result = estimate?.result;
  const due = result && target && profile && suggestionDue(today, target, profile.declinedDate, result.calories);
  if (!due && !always) return null;

  const accept = async () => {
    if (!result || !target) return;
    await setTarget(today, withCalories(target, result.calories), "adaptive");
  };
  const decline = async () => {
    const before = profile?.declinedDate ?? null;
    await targetsRepository.setDeclined(today);
    toast.show({ message: t("nutrition.suggestionDeclined"), actionLabel: t("common.undo"), onAction: () => targetsRepository.setDeclined(before) });
  };

  return (
    <Card title={t("nutrition.adaptive")} icon={Scale} color="var(--color-section-health)">
      <div className="grid grid-cols-1 gap-3">
        {result ? (
          <>
            <p>
              {t("nutrition.adaptiveResult", {
                intake: text.kcal(result.averageIntake),
                change: healthText.signedWeight(result.weightChange),
                burned: text.kcal(result.averageBurned),
                expenditure: text.kcal(result.expenditure),
              })}
            </p>
            {due ? (
              <p className="font-semibold">{t("nutrition.adaptiveSuggestion", { value: text.kcal(result.calories), now: text.kcal(target.calories) })}</p>
            ) : (
              <p className="text-ink-muted">{t(target ? "nutrition.adaptiveLater" : "nutrition.adaptiveNoTarget")}</p>
            )}
            {result.limit && <p className="text-sm">{t(`nutrition.limits.${result.limit}`)}</p>}
            {due && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="primary" icon={Check} onClick={accept}>
                  {t("nutrition.accept")}
                </Button>
                <Button size="sm" icon={X} onClick={decline}>
                  {t("nutrition.decline")}
                </Button>
              </div>
            )}
          </>
        ) : (
          <>
            <p>{t("nutrition.adaptiveHint")}</p>
            {estimate ? (
              <p className="font-semibold tabular-nums">{t("nutrition.adaptiveProgress", { days: estimate.loggedDays, needDays: ADAPTIVE.minLogged, weighings: estimate.weighings, needWeighings: ADAPTIVE.minWeighings })}</p>
            ) : (
              <p className="font-semibold">{t("nutrition.adaptiveNoProfile")}</p>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
