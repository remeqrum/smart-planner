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

/** Single choice from a few options, rendered as a row of clay buttons. */
export function SegmentedControl<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={`cursor-pointer rounded-clay border-2 px-4 py-2 font-bold transition-[background-color,box-shadow,transform] duration-150 ease-out active:translate-x-px active:translate-y-px ${
              selected
                ? "border-primary-edge bg-primary text-on-primary shadow-button"
                : "border-line bg-surface text-ink shadow-clay-sm hover:bg-clay-highlight"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
