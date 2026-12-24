import { useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { buildRule, isLastOfMonth, MAX_COUNT, MAX_INTERVAL, nthOfMonth, weekdayOf, type Frequency, type RecurrenceForm } from "../lib/recurrence";
import { describeRule, monthWeekdayText, weekdayName } from "../lib/recurrenceText";
import { useSettings } from "../settings/SettingsProvider";
import { Field, Select, TextInput } from "./ui/fields";

const FREQUENCIES: Frequency[] = ["none", "daily", "weekly", "monthly", "yearly"];
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

interface RecurrenceFieldsProps {
  value: RecurrenceForm;
  onChange: (value: RecurrenceForm) => void;
  /** Date of the event or task: monthly and yearly rules are described from it. */
  startDate: string;
  /** Rule to describe instead of building one, while the user has not changed it. */
  storedRule?: string | null;
  error?: string;
}

/** Editor of a recurrence rule, shared by events and tasks. */
export function RecurrenceFields({ value, onChange, startDate, storedRule, error }: RecurrenceFieldsProps) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const ids = { frequency: useId(), interval: useId(), monthly: useId(), end: useId(), error: useId() };
  const endRef = useRef<HTMLDivElement>(null);
  // Saving was refused because of the end of the rule: bring the user there.
  useEffect(() => {
    if (error) endRef.current?.querySelector("select")?.focus();
  }, [error]);
  const update = (patch: Partial<RecurrenceForm>) => onChange({ ...value, ...patch });
  const { frequency } = value;
  const rule = storedRule ?? buildRule(value, startDate);
  const weekday = weekdayOf(startDate);
  const nth = nthOfMonth(startDate);
  const ordered = settings.weekStart === 1 ? WEEKDAYS : [7, ...WEEKDAYS.slice(0, 6)];

  const toggleDay = (day: number) => {
    const next = value.weekdays.includes(day) ? value.weekdays.filter((d) => d !== day) : [...value.weekdays, day].sort((a, b) => a - b);
    // At least one day stays selected.
    if (next.length > 0) update({ weekdays: next });
  };

  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("recurrence.title")} htmlFor={ids.frequency}>
          <Select id={ids.frequency} className="w-full" value={frequency} onChange={(e) => update({ frequency: e.target.value as Frequency })}>
            {FREQUENCIES.map((f) => (
              <option key={f} value={f}>
                {t(`recurrence.frequencies.${f}`)}
              </option>
            ))}
          </Select>
        </Field>
        {frequency !== "none" && (
          <Field label={t("recurrence.interval")} htmlFor={ids.interval}>
            <div className="flex items-center gap-2">
              <TextInput
                id={ids.interval}
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_INTERVAL}
                className="max-w-24"
                value={value.interval || ""}
                onChange={(e) => update({ interval: Number(e.target.value) })}
              />
              <span className="text-sm">{t(`recurrence.units.${frequency}`)}</span>
            </div>
          </Field>
        )}
      </div>

      {frequency === "weekly" && (
        <div role="group" aria-label={t("recurrence.weekdays")} className="flex flex-wrap gap-2">
          {ordered.map((day) => (
            <button
              key={day}
              type="button"
              aria-pressed={value.weekdays.includes(day)}
              aria-label={weekdayName(day, settings.language, "long")}
              onClick={() => toggleDay(day)}
              className="ui-choice min-w-11 px-2 py-1.5 text-sm"
            >
              {weekdayName(day, settings.language)}
            </button>
          ))}
        </div>
      )}

      {frequency === "monthly" && (
        <Field label={t("recurrence.monthlyBy")} htmlFor={ids.monthly}>
          <Select id={ids.monthly} className="w-full" value={value.monthlyBy} onChange={(e) => update({ monthlyBy: e.target.value as RecurrenceForm["monthlyBy"] })}>
            <option value="date">{t("recurrence.monthDay", { day: Number(startDate.slice(8)) })}</option>
            {(nth < 5 || value.monthlyBy === "nth") && <option value="nth">{monthWeekdayText(nth === 5 ? -1 : nth, weekday, t)}</option>}
            {(isLastOfMonth(startDate) || value.monthlyBy === "last") && <option value="last">{monthWeekdayText(-1, weekday, t)}</option>}
          </Select>
        </Field>
      )}

      {frequency !== "none" && (
        <>
          <Field label={t("recurrence.end")} htmlFor={ids.end} error={error} errorId={ids.error}>
            <div ref={endRef} className="flex flex-wrap items-center gap-2">
              <Select id={ids.end} value={value.end} onChange={(e) => update({ end: e.target.value as RecurrenceForm["end"] })}>
                <option value="never">{t("recurrence.ends.never")}</option>
                <option value="until">{t("recurrence.ends.until")}</option>
                <option value="count">{t("recurrence.ends.count")}</option>
              </Select>
              {value.end === "until" && (
                <TextInput
                  type="date"
                  required
                  className="max-w-44"
                  aria-label={t("recurrence.ends.until")}
                  aria-invalid={error !== undefined}
                  aria-describedby={error ? ids.error : undefined}
                  value={value.until}
                  onChange={(e) => e.target.value && update({ until: e.target.value })}
                />
              )}
              {value.end === "count" && (
                <TextInput
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_COUNT}
                  className="max-w-24"
                  aria-label={t("recurrence.count")}
                  value={value.count || ""}
                  onChange={(e) => update({ count: Number(e.target.value) })}
                />
              )}
            </div>
          </Field>
          {rule && (
            <p className="text-sm text-ink-muted" aria-live="polite">
              {describeRule(rule, startDate, t, settings.language, settings.dateFormat)}
            </p>
          )}
        </>
      )}
    </div>
  );
}
