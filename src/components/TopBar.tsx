import { Plus, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SECTIONS } from "../app/sections";
import type { NavigationProps } from "./Sidebar";

/** Sections in one row. In a narrow window the name and the shortcut hints give way first. */
export function TopBar({ active, onSelect, onSearch, onQuickEntry }: NavigationProps) {
  const { t } = useTranslation();
  return (
    <header className="ui-topbar flex h-14 shrink-0 items-center pr-7 pl-7 max-[1080px]:pl-0">
      <div translate="no" className="ui-figure mr-6 shrink-0 text-[23px] text-inverse-fg max-[1080px]:hidden">
        {t("app.name")}
      </div>
      <nav aria-label={t("app.name")} className="flex h-full">
        {SECTIONS.map((section, index) => (
          <button
            key={section.id}
            type="button"
            title={`Ctrl + ${index + 1}`}
            aria-current={section.id === active ? "page" : undefined}
            aria-keyshortcuts={`Control+${index + 1}`}
            onClick={() => onSelect(section.id)}
            className="ui-topbar-item h-full px-3 font-medium xl:px-3.5"
          >
            {t(`nav.${section.id}`)}
          </button>
        ))}
      </nav>
      <div className="ml-auto flex shrink-0 items-center gap-4 whitespace-nowrap">
        <button type="button" onClick={onSearch} aria-keyshortcuts="Control+K" title="Ctrl + K" className="ui-topbar-item flex h-9 items-center gap-2 px-1 font-medium">
          <Search size={16} strokeWidth={2} aria-hidden="true" />
          {t("search.title")}
          <kbd className="font-sans text-[13px] opacity-80 max-[1240px]:hidden">Ctrl K</kbd>
        </button>
        <button type="button" onClick={onQuickEntry} aria-keyshortcuts="Control+E" title="Ctrl + E" className="ui-topbar-button flex h-9 items-center gap-2 px-3.5">
          <Plus size={16} strokeWidth={2.5} aria-hidden="true" />
          {t("quickEntry.title")}
          <kbd className="font-sans text-[13px] font-medium opacity-80 max-[1240px]:hidden">Ctrl E</kbd>
        </button>
      </div>
    </header>
  );
}
