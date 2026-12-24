import { useId, useState } from "react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field, TextInput } from "../../../components/ui/fields";
import { NumberInput } from "../../../components/ui/ParsedInput";
import { bodyRepository, type Measurement } from "../../../data/bodyRepository";
import { isHeight } from "../../../lib/nutrition";
import { todayDate } from "../../../lib/time";
import { toShown, toStored } from "../../../lib/units";
import { useHealthText } from "../useHealthText";
import { TypeDialog } from "./TypeDialog";

interface MeasureDialogProps {
  date?: string;
  types: { id: string; name: string }[];
  /** All values, the oldest first. */
  measurements: Measurement[];
  onClose: () => void;
}

/** All measurements of one day. Only the filled fields are saved. */
export function MeasureDialog({ date: initialDate, types, measurements, onClose }: MeasureDialogProps) {
  const { t } = useTranslation();
  const text = useHealthText();
  const toast = useToast();
  const [date, setDate] = useState(initialDate ?? todayDate());
  // Only what was typed: the rest shows what is stored for the day.
  const [typed, setTyped] = useState<Record<string, number | null>>({});
  const [adding, setAdding] = useState(false);
  const id = useId();

  const stored = new Map(measurements.filter((m) => m.date === date).map((m) => [m.type, m]));
  const previous = new Map(measurements.filter((m) => m.date < date).map((m) => [m.type, m.value]));
  // Zero is only the beginning of a number, nothing measures 0.
  const changed = Object.entries(typed).filter(([type, value]) => value !== 0 && value !== (stored.get(type)?.value ?? null));

  const wrongHeight = Boolean(typed.height) && !isHeight(typed.height!);

  const changeDate = (next: string) => {
    setDate(next);
    // Typed values move to the other day only where it has none: its own values are never overwritten unseen.
    const taken = new Set(measurements.filter((m) => m.date === next).map((m) => m.type));
    setTyped(Object.fromEntries(Object.entries(typed).filter(([type, value]) => value !== null && !taken.has(type))));
  };

  const save = async () => {
    // An emptied field takes the stored value away.
    const removed = changed.flatMap(([type, value]) => (value === null ? [stored.get(type)!.id] : []));
    for (const row of removed) await bodyRepository.removeMeasurement(row);
    await bodyRepository.saveMeasurements(date, changed.flatMap(([type, value]) => (value ? [{ type, value }] : [])));
    if (removed.length > 0) {
      toast.deleted(t("body.valueDeleted"), async () => {
        for (const row of removed) await bodyRepository.restoreMeasurement(row);
      });
    }
    onClose();
  };

  return (
    <Dialog
      title={t("body.recordTitle")}
      onClose={onClose}
      onSubmit={save}
      dirty={changed.length > 0}
      footer={
        <>
          <Button variant="ghost" icon={Plus} onClick={() => setAdding(true)}>
            {t("body.newType")}
          </Button>
          <span className="flex-1" />
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary" disabled={changed.length === 0 || wrongHeight}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <Field label={t("workouts.date")} htmlFor={`${id}-date`}>
          <TextInput id={`${id}-date`} type="date" required max={todayDate()} value={date} onChange={(e) => e.target.value && changeDate(e.target.value)} />
        </Field>
        <p className="text-sm text-ink-muted">{t("body.recordHint")}</p>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {types.map((type, i) => {
            const quantity = type.id === "weight" ? "weight" : "length";
            const value = type.id in typed ? typed[type.id] : (stored.get(type.id)?.value ?? null);
            const last = previous.get(type.id);
            const wrong = type.id === "height" && wrongHeight;
            return (
              <Field key={type.id} label={`${type.name}, ${text.unit(quantity)}`} htmlFor={`${id}-${type.id}`} error={wrong ? t("nutrition.wrongHeight") : undefined} errorId={`${id}-height-error`}>
                <NumberInput
                  id={`${id}-${type.id}`}
                  autoFocus={i === 0}
                  max={1000}
                  aria-invalid={wrong || undefined}
                  aria-describedby={wrong ? `${id}-height-error` : undefined}
                  // What it was the last time, so that a typing mistake is easy to see.
                  placeholder={last === undefined ? "" : text.count(toShown(last, quantity, text.units))}
                  value={value === null ? null : toShown(value, quantity, text.units)}
                  onChange={(shown) => setTyped({ ...typed, [type.id]: shown === null ? null : toStored(shown, quantity, text.units) })}
                />
              </Field>
            );
          })}
        </div>
      </div>
      {adding && <TypeDialog onClose={() => setAdding(false)} />}
    </Dialog>
  );
}
