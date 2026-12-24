import { useState } from "react";
import { History, Pencil, Plus, Target as TargetIcon, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button, IconButton } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { targetsRepository } from "../../../data/targetsRepository";
import { useNutritionProfile, useTargets } from "../../../data/useQuery";
import { formatDateString } from "../../../lib/format";
import { NUTRIENTS } from "../../../lib/nutrition";
import { targetOn, type Target } from "../../../lib/nutritionStats";
import { useToday } from "../../../lib/useToday";
import { useSettings } from "../../../settings/SettingsProvider";
import { ProfileCard } from "./ProfileCard";
import { TargetDialog } from "./TargetDialog";
import { useNutritionText } from "./useNutritionText";

const COLOR = "var(--color-section-health)";

/** The profile, the current target and how it changed. */
export function TargetsView() {
  const { t } = useTranslation();
  const { dateFormat } = useSettings().settings;
  const text = useNutritionText();
  const toast = useToast();
  const today = useToday();
  const targets = useTargets();
  const profile = useNutritionProfile();
  const current = targetOn(targets, today);
  const [editing, setEditing] = useState<{ target?: Target } | null>(null);

  const remove = async (target: Target) => {
    await targetsRepository.removeTarget(target.id);
    toast.deleted(t("nutrition.targetDeleted"), () => targetsRepository.restoreTarget(target.id));
  };

  return (
    <div className="ui-sections grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
      {/* The form takes the stored values once, when they are there. */}
      {profile !== undefined && <ProfileCard stored={profile} />}
      <div className="ui-sections grid grid-cols-1 gap-5">
        <Card
          title={t("nutrition.currentTarget")}
          icon={TargetIcon}
          color={COLOR}
          action={
            <Button size="sm" icon={current ? Pencil : Plus} onClick={() => setEditing({})}>
              {t(current ? "nutrition.changeTarget" : "nutrition.enterTarget")}
            </Button>
          }
        >
          {current ? (
            <div className="grid grid-cols-1 gap-3 tabular-nums">
              <p className="ui-number text-3xl font-extrabold">{text.kcal(current.calories)}</p>
              <dl className="grid grid-cols-2 gap-x-8 gap-y-1 text-sm sm:grid-cols-3">
                {NUTRIENTS.map((n) => (
                  <div key={n} className="flex justify-between gap-2">
                    <dt className="text-ink-muted">{t(`nutrition.nutrients.${n}`)}</dt>
                    <dd className="font-semibold">{text.nutrient(current, n)}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">{t("nutrition.water")}</dt>
                  <dd className="font-semibold">{current.water === null ? "-" : text.amount(current.water, "ml")}</dd>
                </div>
              </dl>
              <p className="text-sm text-ink-muted">{t("nutrition.targetHint")}</p>
            </div>
          ) : (
            <EmptyState text={t("nutrition.noTargetYet")} />
          )}
        </Card>
        {targets.length > 0 && (
          <Card title={t("nutrition.targetHistory")} icon={History} color={COLOR}>
            <ul className="grid grid-cols-1 text-sm tabular-nums">
              {[...targets].reverse().map((x) => {
                const date = formatDateString(x.startDate, dateFormat);
                return (
                  <li key={x.id} className="flex items-center gap-3 border-b border-line-soft py-1 last:border-0">
                    <span className="w-24 shrink-0 text-ink-muted">{date}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{text.kcal(x.calories)}</span>
                      <span className="block text-xs text-ink-muted">{[text.macros(x), t(`nutrition.sources.${x.source}`)].filter(Boolean).join(" · ")}</span>
                    </span>
                    <IconButton icon={Pencil} size={16} label={t("nutrition.editTarget", { date })} onClick={() => setEditing({ target: x })} />
                    <IconButton icon={Trash2} size={16} label={t("nutrition.deleteTarget", { date })} onClick={() => remove(x)} />
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </div>
      {editing && <TargetDialog target={editing.target} current={current} profile={profile ?? null} onClose={() => setEditing(null)} />}
    </div>
  );
}
