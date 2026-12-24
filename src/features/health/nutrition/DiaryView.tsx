import { useState } from "react";
import { ChevronLeft, ChevronRight, CopyPlus, Flame, Plus, Scale, Target as TargetIcon, Trash2, Utensils } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../../app/editors";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button, IconButton } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { Dialog } from "../../../components/ui/Dialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { TextInput } from "../../../components/ui/fields";
import { foodLogRepository, type ActivityEntry, type FoodEntry } from "../../../data/foodLogRepository";
import { useActivityTypes, useTargets } from "../../../data/useQuery";
import { formatDateString } from "../../../lib/format";
import { lacksMacros, sumNutrients } from "../../../lib/nutrition";
import { targetOn } from "../../../lib/nutritionStats";
import { weekdayOf } from "../../../lib/recurrence";
import { weekdayName } from "../../../lib/recurrenceText";
import { addDays } from "../../../lib/time";
import { useToday } from "../../../lib/useToday";
import { useSettings } from "../../../settings/SettingsProvider";
import { ActivityDialog } from "./ActivityDialog";
import { MomentFields, momentOn } from "./MomentFields";
import { NutrientBars, ProgressBar } from "./NutrientBars";
import { SuggestionCard } from "./SuggestionCard";
import { useNutritionLog } from "./useNutritionLog";
import { useNutritionText } from "./useNutritionText";
import { WaterCard } from "./WaterCard";

const COLOR = "var(--color-section-health)";

/** Food, water and activity of one day, and what is left of the target. */
export function DiaryView({ onOpenTargets }: { onOpenTargets: () => void }) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const text = useNutritionText();
  const toast = useToast();
  const editors = useEditors();
  const today = useToday();
  // Null follows the calendar, also past midnight.
  const [chosen, setChosen] = useState<string | null>(null);
  const date = chosen ?? today;
  const show = (next: string) => setChosen(next === today ? null : next);
  const { entries, water, activities, sessions, burned } = useNutritionLog(date, date);
  const types = useActivityTypes();
  const target = targetOn(useTargets(), date);
  const [copying, setCopying] = useState<FoodEntry | null>(null);
  const [activity, setActivity] = useState<{ entry?: ActivityEntry } | null>(null);

  const eaten = sumNutrients(entries);
  const burnedToday = burned.get(date) ?? 0;
  const available = target ? target.calories + burnedToday : null;
  const left = available === null ? null : available - eaten.calories;
  const incomplete = entries.filter(lacksMacros).length;
  const relative = date === today ? t("common.today") : date === addDays(today, -1) ? t("common.yesterday") : date === addDays(today, 1) ? t("common.tomorrow") : "";

  const remove = async (e: FoodEntry) => {
    await foodLogRepository.removeEntry(e.id);
    toast.deleted(t("nutrition.entryDeleted"), () => foodLogRepository.restoreEntry(e.id));
  };

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex items-center gap-1">
          <IconButton icon={ChevronLeft} label={t("nutrition.previousDay")} onClick={() => show(addDays(date, -1))} />
          <TextInput type="date" className="w-auto" aria-label={t("workouts.date")} value={date} onChange={(e) => e.target.value && show(e.target.value)} />
          <IconButton icon={ChevronRight} label={t("nutrition.nextDay")} onClick={() => show(addDays(date, 1))} />
        </div>
        <p aria-live="polite" className="font-semibold">
          {[relative, weekdayName(weekdayOf(date), settings.language)].filter(Boolean).join(", ")}
        </p>
        {date !== today && (
          <Button size="sm" onClick={() => setChosen(null)}>
            {t("common.today")}
          </Button>
        )}
      </div>

      {date === today && <SuggestionCard />}

      <div className="ui-sections grid grid-cols-1 items-start gap-5 xl:grid-cols-[3fr_2fr]">
        <div className="ui-sections grid grid-cols-1 gap-5">
          <Card
            title={t("nutrition.eaten")}
            icon={Utensils}
            color={COLOR}
            action={
              <Button size="sm" variant="primary" icon={Plus} onClick={() => editors.logFood({ date })}>
                {t("nutrition.addFood")}
              </Button>
            }
          >
            {entries.length === 0 ? (
              <EmptyState text={t("nutrition.dayEmpty")} />
            ) : (
              <ul className="ui-rows -mx-3 grid grid-cols-1">
                {entries.map((e) => (
                  <li key={e.id} className="flex items-center gap-1 rounded-control pr-2 transition-[background-color] duration-150 ease-out hover:bg-surface-alt">
                    <button type="button" onClick={() => editors.logFood({ entry: e })} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-control py-2 pl-3 text-left">
                      <span className="w-16 shrink-0 text-sm text-ink-muted tabular-nums">{text.time(e.time)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{text.entryName(e)}</span>
                        <span className="block truncate text-xs text-ink-muted tabular-nums">{[text.entryAmount(e), text.macros(e)].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">{text.kcal(e.calories)}</span>
                    </button>
                    <IconButton icon={CopyPlus} size={16} label={t("nutrition.copyNamed", { name: text.entryName(e) })} onClick={() => setCopying(e)} />
                    <IconButton icon={Trash2} size={16} label={t("nutrition.deleteNamed", { name: text.entryName(e) })} onClick={() => remove(e)} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card
            title={t("nutrition.burnedTitle")}
            icon={Flame}
            color={COLOR}
            action={
              <Button size="sm" icon={Plus} onClick={() => setActivity({})}>
                {t("nutrition.addActivity")}
              </Button>
            }
          >
            {sessions.length + activities.length === 0 ? (
              <EmptyState text={t("nutrition.burnedEmpty")} />
            ) : (
              <ul className="ui-rows -mx-3 grid grid-cols-1">
                {sessions.map((s) => (
                  <BurnedRow key={s.id} name={s.title} details={[t("workouts.workout"), s.minutes ? t("workouts.minutesShort", { n: s.minutes }) : ""]} value={s.calories === null ? t("nutrition.notCounted") : text.kcal(s.calories)} onOpen={() => editors.openSession(s.id)} />
                ))}
                {activities.map((a) => (
                  <BurnedRow key={a.id} name={text.activity(a.typeId, types)} details={[text.time(a.time), a.minutes ? t("workouts.minutesShort", { n: a.minutes }) : ""]} value={text.kcal(a.calories)} onOpen={() => setActivity({ entry: a })} />
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="ui-sections grid grid-cols-1 gap-5">
          <Card
            title={t("nutrition.balance")}
            icon={Scale}
            color={COLOR}
            action={
              target && (
                <Button size="sm" variant="ghost" icon={TargetIcon} onClick={onOpenTargets}>
                  {t("nutrition.views.targets")}
                </Button>
              )
            }
          >
            <div className="grid grid-cols-1 gap-4">
              {target && available !== null && left !== null ? (
                <>
                  <p className="tabular-nums">
                    <span className="block text-sm font-medium text-ink-muted">{t(left >= 0 ? "nutrition.left" : "nutrition.tooMuch")}</span>
                    <span className="ui-number text-3xl font-extrabold">{text.kcal(Math.abs(left))}</span>
                  </p>
                  <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm tabular-nums">
                    {(
                      [
                        ["base", target.calories],
                        ["plusBurned", burnedToday],
                        ["available", available],
                        ["minusEaten", eaten.calories],
                      ] as const
                    ).map(([key, value]) => (
                      <div key={key} className="contents">
                        <dt className="text-ink-muted">{t(`nutrition.${key}`)}</dt>
                        <dd className="text-right font-semibold">{text.kcal(value)}</dd>
                      </div>
                    ))}
                  </dl>
                </>
              ) : (
                <>
                  <EmptyState text={t("nutrition.noTarget")} />
                  <Button icon={TargetIcon} className="justify-self-start" onClick={onOpenTargets}>
                    {t("nutrition.calculate")}
                  </Button>
                </>
              )}
              <ProgressBar label={t("nutrition.calories")} value={eaten.calories} target={available} format={text.kcal} limit color="var(--color-chart-tasks)" />
              <NutrientBars values={eaten} target={target} />
              {incomplete > 0 && <p className="text-sm text-ink-muted">{t("nutrition.incomplete", { n: incomplete })}</p>}
            </div>
          </Card>
          <WaterCard date={date} entries={water} target={target?.water ?? null} />
        </div>
      </div>
      {copying && <CopyDialog entry={copying} date={date} onClose={() => setCopying(null)} />}
      {activity && <ActivityDialog date={date} entry={activity.entry} onClose={() => setActivity(null)} />}
    </div>
  );
}

function BurnedRow({ name, details, value, onOpen }: { name: string; details: string[]; value: string; onOpen: () => void }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full cursor-pointer items-center gap-3 rounded-control px-3 py-2 text-left transition-[background-color] duration-150 ease-out hover:bg-surface-alt">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{name}</span>
          <span className="block text-xs text-ink-muted tabular-nums">{details.filter(Boolean).join(" · ")}</span>
        </span>
        <span className="shrink-0 font-semibold tabular-nums">{value}</span>
      </button>
    </li>
  );
}

/** Repeats an entry on another day: a past one today, one of today on a day it was forgotten on. */
function CopyDialog({ entry, date, onClose }: { entry: FoodEntry; date: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const toast = useToast();
  const text = useNutritionText();
  const today = useToday();
  const [moment, setMoment] = useState(() => (date === today ? { date: addDays(today, -1), time: entry.time } : momentOn(today)));
  const copy = async () => {
    const id = await foodLogRepository.copyEntry(entry, moment.date, moment.time);
    toast.show({ message: t("nutrition.copied", { date: formatDateString(moment.date, settings.dateFormat) }), actionLabel: t("common.undo"), onAction: () => foodLogRepository.removeEntry(id) });
    onClose();
  };
  return (
    <Dialog
      title={t("nutrition.copyTitle")}
      width="sm"
      onClose={onClose}
      onSubmit={copy}
      footer={
        <>
          <span className="flex-1" />
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary" autoFocus>
            {t("nutrition.copy")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <p className="col-span-2">{[text.entryName(entry), text.entryAmount(entry), text.kcal(entry.calories)].filter(Boolean).join(" · ")}</p>
        <MomentFields value={moment} onChange={setMoment} />
      </div>
    </Dialog>
  );
}
