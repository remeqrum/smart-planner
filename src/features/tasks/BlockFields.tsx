import { useTranslation } from "react-i18next";
import { TextInput } from "../../components/ui/fields";
import { systemTimeZone } from "../../lib/time";
import { isValidBlock, withStart, type BlockForm } from "./blockForm";

interface BlockFieldsProps {
  value: BlockForm;
  onChange: (value: BlockForm) => void;
  /** Mark an unusable time after the user tried to save. */
  showError?: boolean;
}

/** Date, start and end of a time block in one row. */
export function BlockFields({ value, onChange, showError = false }: BlockFieldsProps) {
  const { t } = useTranslation();
  const invalid = showError && !isValidBlock(value);
  return (
    <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
      <TextInput type="date" className="py-1.5" aria-label={t("blocks.date")} aria-invalid={invalid} value={value.date} onChange={(e) => onChange({ ...value, date: e.target.value })} />
      <TextInput type="time" className="py-1.5" aria-label={t("blocks.start")} aria-invalid={invalid} value={value.start} onChange={(e) => onChange(withStart(value, e.target.value, systemTimeZone()))} />
      <span aria-hidden="true">-</span>
      <TextInput type="time" className="py-1.5" aria-label={t("blocks.end")} aria-invalid={invalid} value={value.end} onChange={(e) => onChange({ ...value, end: e.target.value })} />
      {invalid && <p className="col-span-full text-sm font-bold text-danger">{t("blocks.invalid")}</p>}
    </div>
  );
}
