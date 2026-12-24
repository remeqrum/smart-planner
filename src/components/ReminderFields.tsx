import { useId, useState } from "react";
import { Bell, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LEAD_UNITS, type LeadUnit } from "../lib/leadTime";
import { ALL_DAY_PRESETS, describeReminder, TIMED_PRESETS } from "../lib/reminders";
import { Button } from "./ui/Button";
import { Field, Select, TextInput } from "./ui/fields";

interface ReminderFieldsProps {
  /** Minutes before the start. */
  value: number[];
  allDay: boolean;
  onChange: (value: number[]) => void;
}

const MAX_MINUTES = 365 * LEAD_UNITS.days;

/** List of reminders with presets and a custom "N minutes, hours or days before". */
export function ReminderFields({ value, allDay, onChange }: ReminderFieldsProps) {
  const { t } = useTranslation();
  const id = useId();
  const [custom, setCustom] = useState(false);
  const [amount, setAmount] = useState(1);
  const [unit, setUnit] = useState<LeadUnit>("hours");
  const units = allDay ? (["days"] as const) : (["minutes", "hours", "days"] as const);
  const effectiveUnit = allDay ? "days" : unit;
  const customMinutes = Math.min(MAX_MINUTES, Math.max(0, Math.trunc(amount) || 0) * LEAD_UNITS[effectiveUnit]);

  const add = (minutes: number) => {
    if (!value.includes(minutes)) onChange([...value, minutes].sort((a, b) => a - b));
  };
  const addCustom = () => {
    add(customMinutes);
    setCustom(false);
  };

  return (
    <Field label={t("reminders.title")} htmlFor={id}>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((minutes) => (
            <li key={minutes} className="ui-chip py-1 pr-1 pl-3 text-sm">
              <Bell size={14} strokeWidth={2.4} aria-hidden="true" />
              {describeReminder(minutes, allDay, t)}
              <button
                type="button"
                aria-label={t("reminders.remove", { name: describeReminder(minutes, allDay, t) })}
                onClick={() => onChange(value.filter((m) => m !== minutes))}
                className="ui-button-ghost grid place-items-center rounded-full p-1"
              >
                <X size={14} strokeWidth={2.6} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Select
        id={id}
        className="w-full"
        value={custom ? "custom" : ""}
        onChange={(e) => {
          if (e.target.value === "custom") return setCustom(true);
          setCustom(false);
          if (e.target.value !== "") add(Number(e.target.value));
        }}
      >
        <option value="">{t("reminders.add")}</option>
        {(allDay ? ALL_DAY_PRESETS : TIMED_PRESETS)
          .filter((m) => !value.includes(m))
          .map((m) => (
            <option key={m} value={m}>
              {describeReminder(m, allDay, t)}
            </option>
          ))}
        <option value="custom">{t("reminders.custom")}</option>
      </Select>
      {custom && (
        <div className="flex flex-wrap items-center gap-2">
          <TextInput
            type="number"
            inputMode="numeric"
            min={0}
            autoFocus
            className="max-w-24"
            aria-label={t("reminders.amount")}
            value={amount || ""}
            onChange={(e) => setAmount(Number(e.target.value))}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              addCustom();
            }}
          />
          <Select aria-label={t("reminders.unit")} value={effectiveUnit} onChange={(e) => setUnit(e.target.value as LeadUnit)}>
            {units.map((u) => (
              <option key={u} value={u}>
                {t(`reminders.units.${u}`)}
              </option>
            ))}
          </Select>
          <Button size="sm" onClick={addCustom}>
            {t("common.add")}
          </Button>
        </div>
      )}
    </Field>
  );
}
