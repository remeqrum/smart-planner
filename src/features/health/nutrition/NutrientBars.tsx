import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { NUTRIENTS, type Nutrient, type Nutrients } from "../../../lib/nutrition";
import { useNutritionText } from "./useNutritionText";

interface ProgressBarProps {
  label: string;
  value: number;
  target: number | null;
  format: (value: number) => string;
  /** More than the target is not a success but too much. */
  limit?: boolean;
  color?: string;
}

/** Eaten against the target. Too much is also said in words, not only by the color. */
export function ProgressBar({ label, value, target, format, limit = false, color = "var(--color-chart-tasks)" }: ProgressBarProps) {
  const { t } = useTranslation();
  // The numbers are shown rounded, so a difference that cannot be seen is not one.
  const over = target !== null && limit && format(value) !== format(target) && value > target;
  return (
    <div className="grid grid-cols-1 gap-1 text-sm">
      <div className="flex items-baseline gap-3">
        <span className="min-w-0 flex-1 font-medium">{label}</span>
        {over && (
          <span className="flex items-center gap-1 font-semibold tabular-nums">
            <TriangleAlert size={14} strokeWidth={2.6} aria-hidden="true" className="text-danger" />
            {t("nutrition.over", { n: format(value - target) })}
          </span>
        )}
        <span className="tabular-nums">
          <span className="font-semibold">{format(value)}</span>
          {target !== null && <span className="text-ink-muted"> / {format(target)}</span>}
        </span>
      </div>
      {target !== null && (
        <div aria-hidden="true" className="ui-bar h-2.5 overflow-hidden rounded-full bg-line-soft">
          <div className="h-full rounded-full transition-[width] duration-200 ease-out" style={{ width: `${target > 0 ? Math.min(100, (value / target) * 100) : value > 0 ? 100 : 0}%`, backgroundColor: over ? "var(--color-danger)" : color }} />
        </div>
      )}
    </div>
  );
}

const LIMITS: readonly Nutrient[] = ["fat", "carbs", "sugar", "salt"];
/** Being a little over on fat or carbs is no reason to warn. */
const STRICT: readonly Nutrient[] = ["sugar", "salt"];

/** All nutrients of a day or an average against the targets. */
export function NutrientBars({ values, target }: { values: Nutrients; target: Nutrients | null }) {
  const { t } = useTranslation();
  const text = useNutritionText();
  return (
    <div className="grid grid-cols-1 gap-3">
      {NUTRIENTS.map((n) => (
        <ProgressBar
          key={n}
          label={`${t(`nutrition.nutrients.${n}`)}${target?.[n] != null && STRICT.includes(n) ? `, ${t("nutrition.atMost")}` : ""}`}
          value={values[n] ?? 0}
          target={target?.[n] ?? null}
          format={(v) => t("nutrition.units.g", { n: text.number(v, n) })}
          limit={STRICT.includes(n)}
          color={LIMITS.includes(n) ? "var(--color-chart-events)" : "var(--color-chart-tasks)"}
        />
      ))}
    </div>
  );
}
