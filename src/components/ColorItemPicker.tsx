import { useState } from "react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ColorItem, ColorItemInput } from "../data/colorListRepository";
import { ColorItemDialog } from "./ColorItemDialog";
import { ColorDot } from "./ui/ColorSwatches";
import { onRadioGroupKeyDown } from "./ui/radioGroup";

interface ColorItemPickerProps {
  label: string;
  items: ColorItem[];
  selected: string[];
  onChange: (ids: string[]) => void;
  /** Several items can be chosen (tags) instead of one or none (category, project). */
  multiple?: boolean;
  /** Label of the "nothing" option in single mode. */
  noneLabel?: string;
  createTitle: string;
  onCreate: (input: ColorItemInput) => Promise<ColorItem>;
}

const chipClass = (selected: boolean) =>
  `ui-chip max-w-full cursor-pointer border-2 px-3 py-1 text-sm transition-[border-color,background-color] duration-150 ease-out ${
    selected ? "border-ink bg-surface" : "border-transparent hover:border-line"
  }`;

/** Row of chips to pick one item (radio) or several (checkboxes), with a button to add a new one. */
export function ColorItemPicker({ label, items, selected, onChange, multiple = false, noneLabel, createTitle, onCreate }: ColorItemPickerProps) {
  const { t } = useTranslation();
  const [creating, setCreating] = useState(false);
  const chosen = new Set(selected);
  const role = multiple ? "checkbox" : "radio";

  const toggle = (id: string) => {
    if (!multiple) return onChange([id]);
    onChange(chosen.has(id) ? selected.filter((s) => s !== id) : [...selected, id]);
  };

  const noneSelected = selected.length === 0;
  const options = [
    ...(!multiple && noneLabel ? [{ id: "", name: noneLabel, color: "" }] : []),
    ...items,
  ];

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <div
        role={multiple ? "group" : "radiogroup"}
        aria-label={label}
        onKeyDown={multiple ? undefined : onRadioGroupKeyDown}
        className="flex min-w-0 flex-wrap gap-2"
      >
        {options.map((item, index) => {
          const isSelected = item.id === "" ? noneSelected : chosen.has(item.id);
          const focusable = multiple || isSelected || (noneSelected && !noneLabel && index === 0);
          return (
            <button
              key={item.id || "none"}
              type="button"
              role={role}
              aria-checked={isSelected}
              tabIndex={focusable ? 0 : -1}
              onClick={() => (item.id === "" ? onChange([]) : toggle(item.id))}
              className={chipClass(isSelected)}
            >
              {item.color && <ColorDot color={item.color} />}
              <span className="truncate">{item.name}</span>
            </button>
          );
        })}
      </div>
      <button type="button" onClick={() => setCreating(true)} className="ui-button-ghost inline-flex items-center gap-1 px-2 py-1 text-sm">
        <Plus size={16} strokeWidth={2.6} aria-hidden="true" />
        {t("common.add")}
      </button>
      {creating && (
        <ColorItemDialog
          title={createTitle}
          usedColors={items.map((i) => i.color)}
          onClose={() => setCreating(false)}
          onSave={async (input) => {
            const created = await onCreate(input);
            onChange(multiple ? [...selected, created.id] : [created.id]);
          }}
        />
      )}
    </div>
  );
}
