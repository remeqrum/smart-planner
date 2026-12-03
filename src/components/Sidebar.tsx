import { useTranslation } from "react-i18next";
import { SECTIONS, type SectionId } from "../app/sections";
import { IconTile } from "./ui/IconTile";

interface SidebarProps {
  active: SectionId;
  onSelect: (id: SectionId) => void;
}

export function Sidebar({ active, onSelect }: SidebarProps) {
  const { t } = useTranslation();
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r-3 border-line bg-sidebar px-3 py-5">
      <div className="px-3 pb-5 text-lg font-black text-brand">{t("app.name")}</div>
      <nav aria-label={t("app.name")} className="flex flex-col gap-1.5">
        {SECTIONS.map((section, index) => {
          const selected = section.id === active;
          return (
            <button
              key={section.id}
              type="button"
              aria-current={selected ? "page" : undefined}
              aria-keyshortcuts={`Control+${index + 1}`}
              onClick={() => onSelect(section.id)}
              className={`flex cursor-pointer items-center gap-3 rounded-clay border-2 px-2.5 py-2 text-left font-bold transition-[background-color,box-shadow] duration-150 ease-out ${
                selected
                  ? "border-line bg-surface text-ink shadow-clay-sm"
                  : "border-transparent text-ink-muted hover:bg-surface/70 hover:text-ink"
              }`}
            >
              <IconTile icon={section.icon} color={section.color} size="sm" />
              {t(`nav.${section.id}`)}
            </button>
          );
        })}
      </nav>
      <p className="mt-auto px-3 pt-6 text-xs text-ink-muted">{t("nav.shortcutHint")}</p>
    </aside>
  );
}
