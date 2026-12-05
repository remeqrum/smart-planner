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
}

/** Single choice from a few options, rendered as a row of buttons. */
export function SegmentedControl<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onRadioGroupKeyDown} className="flex flex-wrap gap-2">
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
            className="ui-choice px-4 py-2"
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
