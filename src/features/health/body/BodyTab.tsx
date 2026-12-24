import { useMemo, useState } from "react";
import { LineChart as ChartIcon, Pencil, Ruler, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button, IconButton } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { BODY_TYPES, bodyRepository, type Measurement, type MeasurementType } from "../../../data/bodyRepository";
import { groupBy } from "../../../data/statements";
import { useMeasurements, useMeasurementTypes, useNutritionProfile } from "../../../data/useQuery";
import { formatDateString } from "../../../lib/format";
import { toShown } from "../../../lib/units";
import { useSettings } from "../../../settings/SettingsProvider";
import { LineChart } from "../../stats/LineChart";
import { useHealthText } from "../useHealthText";
import { MeasureDialog } from "./MeasureDialog";
import { PhotosCard } from "./PhotosCard";
import { TypeDialog } from "./TypeDialog";

const COLOR = "var(--color-section-health)";
const PAGE = 10;

const quantityOf = (type: string) => (type === "weight" ? "weight" : "length");

/** Weight, girths and progress photos. */
export function BodyTab() {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const { language, dateFormat, units } = settings;
  const text = useHealthText();
  const toast = useToast();
  const measurements = useMeasurements();
  const types = useMeasurementTypes();
  const profile = useNutritionProfile();
  const [chosen, setChosen] = useState("weight");
  const [measuring, setMeasuring] = useState<{ date?: string } | null>(null);
  const [renaming, setRenaming] = useState<MeasurementType | null>(null);
  const [limit, setLimit] = useState(PAGE);

  const byType = useMemo(() => groupBy(measurements, "type"), [measurements]);
  const all = [...BODY_TYPES.map((id) => ({ id: id as string, name: t(`body.types.${id}`) })), ...types];
  const current = all.find((x) => x.id === chosen) ?? all[0];
  const custom = types.find((x) => x.id === current.id);
  const values = byType.get(current.id) ?? [];
  const quantity = quantityOf(current.id);

  const signed = useMemo(() => new Intl.NumberFormat(language, { signDisplay: "exceptZero", maximumFractionDigits: 2 }), [language]);
  const change = (now: Measurement, before: Measurement | undefined) => {
    if (!before) return "";
    const q = quantityOf(now.type);
    return `${signed.format(toShown(now.value, q, units) - toShown(before.value, q, units))} ${text.unit(q)}`;
  };
  const shortDate = useMemo(() => new Intl.DateTimeFormat(language, { day: "numeric", month: "numeric", year: "2-digit" }), [language]);

  const removeValue = async (m: Measurement) => {
    await bodyRepository.removeMeasurement(m.id);
    toast.deleted(t("body.valueDeleted"), () => bodyRepository.restoreMeasurement(m.id));
  };
  const removeType = async (type: MeasurementType) => {
    await bodyRepository.removeType(type.id);
    setChosen("weight");
    toast.deleted(t("body.typeDeleted"), () => bodyRepository.restoreType(type.id));
  };

  return (
    <div className="ui-sections grid grid-cols-1 gap-5">
      <Card
        title={t("body.measurements")}
        icon={Ruler}
        color={COLOR}
        action={
          <Button size="sm" variant="primary" icon={Pencil} onClick={() => setMeasuring({})}>
            {t("body.record")}
          </Button>
        }
      >
        <ul aria-label={t("body.measurements")} className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
          {all.map(({ id, name }) => {
            const list = byType.get(id) ?? [];
            const last = list.at(-1);
            // The height may be known from the nutrition targets before it is measured here.
            const known = last?.value ?? (id === "height" ? profile?.height : undefined);
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-pressed={id === current.id}
                  onClick={() => {
                    setChosen(id);
                    setLimit(PAGE);
                  }}
                  className="ui-choice ui-choice-figure flex h-full w-full flex-col px-4 py-2.5 text-left"
                >
                  <span className="w-full truncate text-sm">{name}</span>
                  <span className="ui-number text-lg font-extrabold tabular-nums">{known === undefined ? "-" : text.amount(known, quantityOf(id))}</span>
                  <span className="ui-choice-hint text-xs tabular-nums">{last ? [formatDateString(last.date, dateFormat), change(last, list.at(-2))].filter(Boolean).join(", ") : t(known === undefined ? "body.noValues" : "body.fromProfile")}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card
        title={current.name}
        icon={ChartIcon}
        color={COLOR}
        action={
          custom && (
            <span className="flex">
              <IconButton icon={Pencil} label={t("body.renameType", { name: custom.name })} onClick={() => setRenaming(custom)} />
              <IconButton icon={Trash2} label={t("body.deleteType", { name: custom.name })} onClick={() => removeType(custom)} />
            </span>
          )
        }
      >
        {values.length === 0 ? (
          <EmptyState text={t("body.empty")} />
        ) : (
          <div className="grid grid-cols-1 gap-4">
            <LineChart
              label={current.name}
              points={values.map((m) => ({ id: m.id, date: m.date, value: toShown(m.value, quantity, units) }))}
              color="var(--color-chart-tasks)"
              formatDate={(date) => formatDateString(date, dateFormat)}
              formatShortDate={(date) => shortDate.format(date)}
              format={(v) => `${text.count(v)} ${text.unit(quantity)}`}
              formatTick={text.count}
            />
            <section>
              <h3 className="ui-subheading mb-1 text-sm font-bold">{t("body.history")}</h3>
              <ul className="grid max-w-md grid-cols-1 text-sm tabular-nums">
                {values
                  .map((m, i) => ({ m, change: change(m, values[i - 1]) }))
                  .reverse()
                  .slice(0, limit)
                  .map(({ m, change }) => {
                    const date = formatDateString(m.date, dateFormat);
                    return (
                      <li key={m.id} className="flex items-center gap-3 border-b border-line-soft last:border-0">
                        <span className="w-24 text-ink-muted">{date}</span>
                        <span className="font-semibold">{text.amount(m.value, quantity)}</span>
                        <span className="flex-1 text-ink-muted">{change}</span>
                        <IconButton icon={Pencil} size={16} label={t("body.editValue", { date })} onClick={() => setMeasuring({ date: m.date })} />
                        <IconButton icon={Trash2} size={16} label={t("body.deleteValue", { date })} onClick={() => removeValue(m)} />
                      </li>
                    );
                  })}
              </ul>
              {values.length > limit && (
                <Button size="sm" variant="ghost" className="mt-2" onClick={() => setLimit(limit + PAGE * 3)}>
                  {t("workouts.showMore")}
                </Button>
              )}
            </section>
          </div>
        )}
      </Card>

      <PhotosCard />

      {measuring && <MeasureDialog date={measuring.date} types={all} measurements={measurements} onClose={() => setMeasuring(null)} />}
      {renaming && <TypeDialog type={renaming} onClose={() => setRenaming(null)} />}
    </div>
  );
}
