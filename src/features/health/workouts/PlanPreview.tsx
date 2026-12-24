import { useMemo } from "react";
import { TrendingUp } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { programsRepository } from "../../../data/programsRepository";
import { useExercises, useSessions } from "../../../data/useQuery";
import { formatDateString } from "../../../lib/format";
import { exceedsPlan, lastResult, planWithLast, suggestNext, type Suggestion } from "../../../lib/workoutLog";
import type { TemplateExercise, WorkoutTemplate } from "../../../lib/workouts";
import { useSettings } from "../../../settings/SettingsProvider";
import { useHealthText } from "../useHealthText";
import { useProgressionSteps } from "./useProgressionSteps";

/** What is planned for a workout, how it went the last time, and what to try now. */
export function PlanPreview({ template, date }: { template: WorkoutTemplate; date: string }) {
  const { t } = useTranslation();
  const { dateFormat } = useSettings().settings;
  const toast = useToast();
  const text = useHealthText();
  const steps = useProgressionSteps();
  const { byId } = useExercises();
  const sessions = useSessions();

  const rows = useMemo(
    () =>
      template.exercises.map((plan) => {
        const exercise = byId.get(plan.exerciseId);
        const type = exercise?.type ?? "weight";
        const last = lastResult(sessions, plan.exerciseId, { date });
        const suggestion = last && suggestNext(type, last.exercise, steps);
        return { plan, type, name: exercise?.name ?? t("workouts.unknownExercise"), last, suggestion: suggestion && exceedsPlan(suggestion, plan) ? suggestion : null };
      }),
    [template, byId, sessions, date, steps, t],
  );

  const apply = async (plan: TemplateExercise, suggestion: Suggestion) => {
    await programsRepository.setTargets({ ...plan, ...suggestion });
    toast.show({ message: t("workouts.planChanged"), actionLabel: t("common.undo"), onAction: () => programsRepository.setTargets(plan) });
  };

  if (rows.length === 0) return <EmptyState text={t("workouts.templateEmpty")} />;
  return (
    <div className="grid grid-cols-1 gap-2">
      {template.note && <p className="text-sm text-ink-muted">{template.note}</p>}
      <ol className="grid grid-cols-1">
        {rows.map(({ plan, type, name, last, suggestion }) => (
          <li key={plan.id} className="grid gap-0.5 border-b border-line-soft py-2 last:border-0">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="min-w-0 flex-1 font-medium">{name}</span>
              <span className="font-semibold tabular-nums">{text.plan({ ...planWithLast(plan, last?.exercise ?? null), sets: plan.sets }, type)}</span>
            </div>
            {plan.note && <p className="text-sm text-ink-muted">{plan.note}</p>}
            {last && (
              <p className="text-sm text-ink-muted tabular-nums">
                {t("workouts.lastTime", { date: formatDateString(last.date, dateFormat), sets: text.sets(last.exercise.sets.filter((s) => s.done), type) })}
              </p>
            )}
            {suggestion && (
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <TrendingUp size={16} strokeWidth={2.4} aria-hidden="true" className="text-success" />
                <span>{t("workouts.suggestion", { value: text.suggestion(suggestion) })}</span>
                <Button size="sm" className="min-h-7!" onClick={() => apply(plan, suggestion)}>
                  {t("workouts.putInPlan")}
                </Button>
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
