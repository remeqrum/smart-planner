import { useId, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ColorItemPicker } from "../../components/ColorItemPicker";
import { useToast } from "../../components/toast/ToastProvider";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { ColorDot } from "../../components/ui/ColorSwatches";
import { Field, TextInput } from "../../components/ui/fields";
import { dayLabelsRepository, dayLabelTypesRepository, type DayLabel, type DayLabelInput } from "../../data/dayLabelsRepository";
import { useDayLabelTypes } from "../../data/useQuery";
import { formatDateString } from "../../lib/format";
import { useSettings } from "../../settings/SettingsProvider";

interface DayLabelDialogProps {
  /** Existing label to edit; omit to add one. */
  label?: DayLabel;
  /** Prefilled date of a new label. */
  date: string;
  /** Labels on screen, listed so they can be changed from the keyboard too. */
  visible: DayLabel[];
  onEdit: (label: DayLabel) => void;
  onClose: () => void;
}

/** Adds, changes or removes a colored label on a day or a range of days. */
export function DayLabelDialog({ label, date, visible, onEdit, onClose }: DayLabelDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const { settings } = useSettings();
  const types = useDayLabelTypes();
  const [form, setForm] = useState<DayLabelInput>(() =>
    label ? { typeId: label.typeId, startDate: label.startDate, endDate: label.endDate } : { typeId: "", startDate: date, endDate: date },
  );
  const initial = useRef(form);
  const [showErrors, setShowErrors] = useState(false);
  const ids = { start: useId(), end: useId(), type: useId() };
  const typeMissing = form.typeId === "";

  const save = async () => {
    if (typeMissing) return setShowErrors(true);
    if (label) await dayLabelsRepository.update(label.id, form);
    else await dayLabelsRepository.create(form);
    onClose();
  };

  const period = (l: DayLabel) =>
    [l.startDate, l.endDate].filter((d, i) => i === 0 || d !== l.startDate).map((d) => formatDateString(d, settings.dateFormat)).join(" - ");

  const remove = async () => {
    if (!label) return;
    await dayLabelsRepository.remove(label.id);
    toast.deleted(t("dayLabels.deleted"), () => dayLabelsRepository.restore(label.id));
    onClose();
  };

  return (
    <Dialog
      title={t(label ? "dayLabels.edit" : "dayLabels.add")}
      onClose={onClose}
      onSubmit={save}
      dirty={JSON.stringify(form) !== JSON.stringify(initial.current)}
      footer={
        <>
          {label && (
            <Button variant="danger" icon={Trash2} onClick={remove}>
              {t("common.delete")}
            </Button>
          )}
          <span className="flex-1" />
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary">
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <div className="grid grid-cols-1 gap-1.5">
          <span className="text-sm font-semibold">{t("dayLabels.type")}</span>
          <ColorItemPicker
            label={t("dayLabels.type")}
            items={types}
            selected={form.typeId ? [form.typeId] : []}
            onChange={(selected) => setForm({ ...form, typeId: selected[0] ?? "" })}
            createTitle={t("dayLabels.newType")}
            onCreate={(input) => dayLabelTypesRepository.create(input)}
          />
          <p id={ids.type} role={showErrors && typeMissing ? "alert" : undefined} className={`text-sm ${showErrors && typeMissing ? "font-semibold text-danger" : "text-ink-muted"}`}>
            {typeMissing && t(types.length === 0 ? "dayLabels.createType" : "dayLabels.chooseType")}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("dayLabels.from")} htmlFor={ids.start}>
            <TextInput
              id={ids.start}
              type="date"
              required
              value={form.startDate}
              onChange={(e) => {
                const startDate = e.target.value;
                if (startDate) setForm({ ...form, startDate, endDate: form.endDate < startDate ? startDate : form.endDate });
              }}
            />
          </Field>
          <Field label={t("dayLabels.to")} htmlFor={ids.end}>
            <TextInput
              id={ids.end}
              type="date"
              required
              value={form.endDate}
              onChange={(e) => {
                const endDate = e.target.value;
                if (endDate) setForm({ ...form, endDate, startDate: form.startDate > endDate ? endDate : form.startDate });
              }}
            />
          </Field>
        </div>
        {!label && visible.length > 0 && (
          <div className="grid grid-cols-1 gap-1">
            <h3 className="ui-subheading text-sm font-bold">{t("dayLabels.onScreen")}</h3>
            <ul className="-mx-3 grid grid-cols-1">
              {visible.map((l) => (
                <li key={l.id}>
                  <button type="button" onClick={() => onEdit(l)} className="ui-button-ghost flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm">
                    <ColorDot color={l.color} />
                    <span className="min-w-0 flex-1 truncate text-ink">{l.name}</span>
                    <span className="tabular-nums">{period(l)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Dialog>
  );
}
