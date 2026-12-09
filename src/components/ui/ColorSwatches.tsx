import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PRESET_COLORS } from "../../lib/colors";
import { readableOn } from "../../theme/tokens";
import { onRadioGroupKeyDown } from "./radioGroup";

interface ColorSwatchesProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

export function ColorSwatches({ label, value, onChange }: ColorSwatchesProps) {
  const { t } = useTranslation();
  const current = value.toLowerCase();
  const hasMatch = PRESET_COLORS.some((c) => c.hex === current);
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onRadioGroupKeyDown} className="flex flex-wrap gap-2">
      {PRESET_COLORS.map((c, i) => {
        const selected = c.hex === current;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={t(`colors.${c.id}`)}
            title={t(`colors.${c.id}`)}
            tabIndex={selected || (!hasMatch && i === 0) ? 0 : -1}
            onClick={() => onChange(c.hex)}
            className={`grid size-8 cursor-pointer place-items-center rounded-full transition-[box-shadow] duration-150 ease-out ${
              selected ? "ring-2 ring-ink ring-offset-2 ring-offset-surface" : "hover:ring-2 hover:ring-line hover:ring-offset-1 hover:ring-offset-surface"
            }`}
            style={{ backgroundColor: c.hex }}
          >
            {selected && <Check size={16} strokeWidth={3} aria-hidden="true" style={{ color: readableOn(c.hex) }} />}
          </button>
        );
      })}
    </div>
  );
}

/** Small round color marker. */
export function ColorDot({ color, size = 10 }: { color: string; size?: number }) {
  return <span aria-hidden="true" className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, backgroundColor: color }} />;
}
