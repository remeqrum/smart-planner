import { Plus, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../app/editors";
import { IconButton } from "../../components/ui/Button";
import { ColorDot } from "../../components/ui/ColorSwatches";
import type { DayLabel } from "../../data/dayLabelsRepository";
import { useTargets } from "../../data/useQuery";
import { sumNutrients } from "../../lib/nutrition";
import { targetOn } from "../../lib/nutritionStats";
import { dateToJs } from "../../lib/time";
import { useSettings } from "../../settings/SettingsProvider";
import { useNutritionLog } from "../health/nutrition/useNutritionLog";
import { useNutritionText } from "../health/nutrition/useNutritionText";
import { WaterButtons } from "../health/nutrition/WaterCard";

interface DayLeafProps {
  today: string;
  summary: string;
  labels: DayLabel[];
}

/** The sheet of the day: a big date, red on days off as in a printed calendar, and what was eaten. */
export function DayLeaf({ today, summary, labels }: DayLeafProps) {
  const { t } = useTranslation();
  const { language } = useSettings().settings;
  const date = dateToJs(today);
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(language, options).format(date);
  const dayOff = date.getDay() === 0 || date.getDay() === 6;

  return (
    <aside className="ui-leaf flex w-76 shrink-0 flex-col overflow-x-hidden overflow-y-auto px-7 py-5.5 max-[1180px]:w-60 max-[1180px]:px-4">
      <h1>
        <span className="sr-only">{part({ weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span>
        <span aria-hidden="true">
          <span className="ui-sheet-title flex justify-between">
            <span className="first-letter:uppercase">{part({ month: "long" })}</span>
            <span>{date.getFullYear()}</span>
          </span>
          <span className={`ui-leaf-number mt-6 mb-5 block ${dayOff ? "text-danger" : ""}`}>{date.getDate()}</span>
          <span className={`ui-page-title block first-letter:uppercase ${dayOff ? "text-danger" : ""}`}>{part({ weekday: "long" })}</span>
        </span>
      </h1>
      <p className="mt-1.5 text-ink-muted">{summary}</p>
      {labels.length > 0 && (
        <ul aria-label={t("dayLabels.today")} className="mt-3 grid gap-1">
          {labels.map((label) => (
            <li key={label.id} className="flex items-center gap-2 font-semibold">
              <ColorDot color={label.color} />
              <span className="min-w-0 truncate">{label.name}</span>
            </li>
          ))}
        </ul>
      )}
      <LeafNutrition today={today} />
    </aside>
  );
}

function LeafNutrition({ today }: { today: string }) {
  const { t } = useTranslation();
  const editors = useEditors();
  const text = useNutritionText();
  const { entries, water, burned } = useNutritionLog(today, today);
  const target = targetOn(useTargets(), today);
  const eaten = sumNutrients(entries);
  const drunk = water.reduce((sum, e) => sum + e.amount, 0);
  const calories = target && target.calories + (burned.get(today) ?? 0);
  // The numbers are shown rounded, so a difference that cannot be seen is not one.
  const over = calories !== null && eaten.calories > calories && text.kcal(eaten.calories) !== text.kcal(calories);

  return (
    <section className="mt-auto pt-6">
      <div className="flex min-h-11 items-center justify-between border-t-3 border-ink pt-1">
        <h2 className="ui-sheet-title">{t("today.nutrition")}</h2>
        <IconButton icon={Plus} label={t("nutrition.addFood")} onClick={() => editors.logFood()} className="-mr-1.5" />
      </div>
      <dl>
        <Amount label={t("nutrition.calories")} value={eaten.calories} target={calories} format={text.kcal} number={text.number} />
        <Amount label={t("nutrition.nutrients.protein")} value={eaten.protein ?? 0} target={target?.protein ?? null} format={(v) => text.amount(v)} number={text.number} />
        <Amount label={t("nutrition.water")} value={drunk} target={target?.water ?? null} format={(v) => text.amount(v, "ml")} number={text.number} />
      </dl>
      {over && (
        <p className="flex items-center gap-1.5 pb-2 font-semibold">
          <TriangleAlert size={15} strokeWidth={2.4} aria-hidden="true" className="text-danger" />
          {t("nutrition.over", { n: text.kcal(eaten.calories - calories) })}
        </p>
      )}
      <div className="flex flex-wrap gap-2 *:flex-auto *:px-1 *:whitespace-nowrap max-[1180px]:gap-1">
        <WaterButtons date={today} plain />
      </div>
      {!target && <p className="mt-3 text-sm text-ink-muted">{t("nutrition.todayNoTarget")}</p>}
    </section>
  );
}

interface AmountProps {
  label: string;
  value: number;
  target: number | null;
  /** With the unit, `number` is without. */
  format: (value: number) => string;
  number: (value: number) => string;
}

function Amount({ label, value, target, format, number }: AmountProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-2 border-t border-line py-1.5 whitespace-nowrap">
      <dt>{label}</dt>
      <dd className="ml-auto text-ink-muted">
        <span className="ui-figure text-[21px] text-ink">{target === null ? format(value) : number(value)}</span>
        {target !== null && ` ${t("today.of", { total: format(target) })}`}
      </dd>
    </div>
  );
}
