import { onRadioGroupKeyDown } from "./radioGroup";

interface Option<T> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T> {
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: "sm" | "md";
}

/** Single choice from a few options, rendered as a row of buttons. */
export function SegmentedControl<T extends string | number>({
  label,
  options,
  value,
  onChange,
  size = "md",
}: SegmentedControlProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onRadioGroupKeyDown} className="ui-segments flex flex-wrap gap-2">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={`ui-choice py-1 ${size === "sm" ? "min-h-9 px-3 text-sm" : "min-h-10 px-4"}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
