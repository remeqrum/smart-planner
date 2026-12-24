import { useEffect, useId, useMemo, useState, type KeyboardEvent } from "react";
import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { LogItem } from "./foodSearch";

export interface PickerSection {
  title: string;
  items: { item: LogItem; details: string }[];
}

interface FoodPickerProps {
  label: string;
  query: string;
  onQuery: (query: string) => void;
  /** Lists for an empty query, or one list of results. */
  sections: PickerSection[];
  empty: string;
  onPick: (item: LogItem) => void;
}

/** A search field with a list under it. The keyboard stays in the field: arrows move, Enter picks. */
export function FoodPicker({ label, query, onQuery, sections, empty, onPick }: FoodPickerProps) {
  const { t } = useTranslation();
  const [active, setActive] = useState(0);
  const id = useId();
  const flat = useMemo(() => sections.flatMap((s) => s.items), [sections]);
  const at = Math.min(active, flat.length - 1);
  const optionId = (i: number) => `${id}-${i}`;

  useEffect(() => setActive(0), [query]);

  const move = (to: number) => {
    setActive(to);
    document.getElementById(optionId(to))?.scrollIntoView({ block: "nearest" });
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      if (flat[at]) onPick(flat[at].item);
    } else if (flat.length === 0) return;
    else if (e.key === "ArrowDown") move((at + 1) % flat.length);
    else if (e.key === "ArrowUp") move((at - 1 + flat.length) % flat.length);
    else return;
    e.preventDefault();
  };

  let index = -1;
  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="relative">
        <Search size={18} strokeWidth={2.4} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" />
        <input
          autoFocus
          type="search"
          role="combobox"
          aria-label={label}
          aria-expanded={flat.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={flat.length > 0 ? optionId(at) : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          placeholder={t("nutrition.searchPlaceholder")}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={onKeyDown}
          className="ui-input min-h-10 w-full py-1 pr-3 pl-10"
        />
      </div>
      <div id={`${id}-list`} role="listbox" aria-label={label} className="grid h-[44vh] content-start gap-3 overflow-y-auto">
        {sections.map((section) =>
          section.items.length === 0 ? null : (
            <div key={section.title} role="group" aria-label={section.title} className="grid grid-cols-1 gap-0.5">
              <p aria-hidden="true" className="px-3 text-xs font-medium text-ink-muted">
                {section.title}
              </p>
              {section.items.map(({ item, details }) => {
                index++;
                const i = index;
                return (
                  <div
                    key={`${item.kind}-${item.id}`}
                    id={optionId(i)}
                    role="option"
                    aria-selected={i === at}
                    onMouseMove={() => i !== at && setActive(i)}
                    onClick={() => onPick(item)}
                    className={`cursor-pointer rounded-control px-3 py-1.5 ${i === at ? "bg-surface-alt" : ""}`}
                  >
                    <span className="block font-medium">{item.name}</span>
                    <span className="block text-xs text-ink-muted tabular-nums">{details}</span>
                  </div>
                );
              })}
            </div>
          ),
        )}
        {flat.length === 0 && <p className="ui-empty px-4 py-3 text-sm">{empty}</p>}
      </div>
      <p aria-live="polite" className="sr-only">
        {query.trim() === "" ? "" : t("nutrition.found", { n: flat.length })}
      </p>
    </div>
  );
}
