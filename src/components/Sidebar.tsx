import { Search, Zap } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SECTIONS, type SectionId } from "../app/sections";
import { IconTile } from "./ui/IconTile";

export interface NavigationProps {
  active: SectionId;
  onSelect: (id: SectionId) => void;
  onSearch: () => void;
  onQuickEntry: () => void;
}

export function Sidebar({ active, onSelect, onSearch, onQuickEntry }: NavigationProps) {
  const { t } = useTranslation();
  return (
    <aside className="ui-sidebar flex w-60 shrink-0 flex-col px-3 py-5">
      <div translate="no" className="ui-sidebar-brand px-3 pb-4 text-lg">
        {t("app.name")}
      </div>
      <button
        type="button"
        onClick={onQuickEntry}
        aria-keyshortcuts="Control+E"
        className="ui-button-primary mb-2 flex items-center gap-3 px-3 py-2 text-left text-sm"
      >
        <Zap size={18} strokeWidth={2.4} aria-hidden="true" />
        <span className="flex-1">{t("quickEntry.title")}</span>
        <kbd className="font-sans text-xs">Ctrl E</kbd>
      </button>
      <button
        type="button"
        onClick={onSearch}
        aria-keyshortcuts="Control+K"
        className="ui-nav-item mb-3 flex items-center gap-3 px-3 py-2 text-left text-sm"
      >
        <Search size={18} strokeWidth={2.4} aria-hidden="true" />
        <span className="flex-1">{t("search.title")}</span>
        <kbd className="font-sans text-xs opacity-80">Ctrl K</kbd>
      </button>
      <nav aria-label={t("app.name")} className="flex flex-col gap-1.5">
        {SECTIONS.map((section, index) => (
          <button
            key={section.id}
            type="button"
            aria-current={section.id === active ? "page" : undefined}
            aria-keyshortcuts={`Control+${index + 1}`}
            onClick={() => onSelect(section.id)}
            className="ui-nav-item flex items-center gap-3 px-2.5 py-2 text-left"
          >
            <IconTile icon={section.icon} color={section.color} size="sm" />
            {t(`nav.${section.id}`)}
          </button>
        ))}
      </nav>
      <p className="ui-sidebar-hint mt-auto px-3 pt-6 text-xs">{t("nav.shortcutHint")}</p>
    </aside>
  );
}
