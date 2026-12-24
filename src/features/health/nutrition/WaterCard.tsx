import { useId, useState } from "react";
import { Droplet, Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { Dialog } from "../../../components/ui/Dialog";
import { Field } from "../../../components/ui/fields";
import { NumberInput } from "../../../components/ui/ParsedInput";
import { foodLogRepository, type WaterEntry } from "../../../data/foodLogRepository";
import { newId } from "../../../data/records";
import { useSettings } from "../../../settings/SettingsProvider";
import { MomentFields, momentOn, type Moment } from "./MomentFields";
import { ProgressBar } from "./NutrientBars";
import { useNutritionText } from "./useNutritionText";

const WATER_COLOR = "var(--color-chart-events)";

/** One click adds a glass. */
export function WaterButtons({ date, plain = false }: { date: string; plain?: boolean }) {
  const { t } = useTranslation();
  const text = useNutritionText();
  const toast = useToast();
  const { waterAmounts } = useSettings().settings;
  const add = async (amount: number) => {
    const entry: WaterEntry = { id: newId(), ...momentOn(date), amount };
    await foodLogRepository.saveWater(entry);
    toast.show({ message: t("nutrition.waterAdded", { amount: text.amount(amount, "ml") }), actionLabel: t("common.undo"), onAction: () => foodLogRepository.removeWater(entry.id) });
  };
  return waterAmounts.map((amount, i) => (
    <Button key={i} size="sm" icon={plain ? undefined : Droplet} aria-label={t("nutrition.addWater", { amount: text.amount(amount, "ml") })} onClick={() => add(amount)}>
      {`+${text.amount(amount, "ml")}`}
    </Button>
  ));
}

export function WaterBar({ label, total, target }: { label: string; total: number; target: number | null }) {
  const text = useNutritionText();
  return <ProgressBar label={label} value={total} target={target} format={(v) => text.amount(v, "ml")} color={WATER_COLOR} />;
}

export function WaterCard({ date, entries, target }: { date: string; entries: WaterEntry[]; target: number | null }) {
  const { t } = useTranslation();
  const text = useNutritionText();
  const [editing, setEditing] = useState<{ entry?: WaterEntry } | null>(null);
  return (
    <Card title={t("nutrition.water")} icon={Droplet} color="var(--color-section-health)">
      <div className="grid grid-cols-1 gap-3">
        <WaterBar label={t("nutrition.drunk")} total={entries.reduce((sum, e) => sum + e.amount, 0)} target={target} />
        <div className="flex flex-wrap gap-2">
          <WaterButtons date={date} />
          <Button size="sm" variant="ghost" icon={Plus} onClick={() => setEditing({})}>
            {t("nutrition.otherAmount")}
          </Button>
        </div>
        {entries.length > 0 && (
          <ul aria-label={t("nutrition.waterEntries")} className="flex flex-wrap gap-1.5">
            {entries.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => setEditing({ entry: e })} className="ui-chip cursor-pointer px-3 py-1 text-sm tabular-nums">
                  <span className="text-ink-muted">{text.time(e.time)}</span>
                  {text.amount(e.amount, "ml")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {editing && <WaterDialog date={date} entry={editing.entry} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function WaterDialog({ date, entry, onClose }: { date: string; entry?: WaterEntry; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [amount, setAmount] = useState<number | null>(entry?.amount ?? null);
  const [initial] = useState<Moment>(() => (entry ? { date: entry.date, time: entry.time } : momentOn(date)));
  const [moment, setMoment] = useState(initial);
  const [showErrors, setShowErrors] = useState(false);
  const id = useId();

  const save = async () => {
    if (!amount) {
      setShowErrors(true);
      document.getElementById(`${id}-amount`)?.focus();
      return;
    }
    await foodLogRepository.saveWater({ id: entry?.id ?? newId(), ...moment, amount });
    onClose();
  };
  const remove = async (e: WaterEntry) => {
    await foodLogRepository.removeWater(e.id);
    toast.deleted(t("nutrition.entryDeleted"), () => foodLogRepository.restoreWater(e.id));
    onClose();
  };

  return (
    <Dialog
      title={t("nutrition.water")}
      width="sm"
      onClose={onClose}
      onSubmit={save}
      dirty={amount !== (entry?.amount ?? null) || moment !== initial}
      footer={
        <>
          {entry && (
            <Button variant="danger" icon={Trash2} onClick={() => remove(entry)}>
              {t("common.delete")}
            </Button>
          )}
          <span className="flex-1" />
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary">
            {t(entry ? "common.save" : "common.add")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <Field className="col-span-2" label={t("nutrition.amountMl")} htmlFor={`${id}-amount`} error={showErrors && !amount ? t("nutrition.countRequired") : undefined} errorId={`${id}-error`}>
          <NumberInput id={`${id}-amount`} autoFocus max={10_000} value={amount} aria-invalid={(showErrors && !amount) || undefined} aria-describedby={showErrors && !amount ? `${id}-error` : undefined} onChange={setAmount} />
        </Field>
        <MomentFields value={moment} onChange={setMoment} />
      </div>
    </Dialog>
  );
}
