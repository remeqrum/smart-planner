import { weekdayName } from "../lib/recurrenceText";
import { useSettings } from "../settings/SettingsProvider";

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

interface WeekdayPickerProps {
  label: string;
  /** ISO weekdays, 1 = Monday. At least one stays selected. */
  value: number[];
  onChange: (value: number[]) => void;
}

export function WeekdayPicker({ label, value, onChange }: WeekdayPickerProps) {
  const { settings } = useSettings();
  const ordered = settings.weekStart === 1 ? WEEKDAYS : [7, ...WEEKDAYS.slice(0, 6)];
  const toggle = (day: number) => {
    const next = value.includes(day) ? value.filter((d) => d !== day) : [...value, day].sort((a, b) => a - b);
    if (next.length > 0) onChange(next);
  };
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {ordered.map((day) => (
        <button
          key={day}
          type="button"
          aria-pressed={value.includes(day)}
          aria-label={weekdayName(day, settings.language, "long")}
          onClick={() => toggle(day)}
          className="ui-choice min-w-11 px-2 py-1.5 text-sm"
        >
          {weekdayName(day, settings.language)}
        </button>
      ))}
    </div>
  );
}
