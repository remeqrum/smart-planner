import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ComingSoon } from "../components/ComingSoon";
import { Sidebar } from "../components/Sidebar";
import { PageHeader } from "../components/ui/PageHeader";
import { HealthPage } from "../features/health/HealthPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { TodayPage } from "../features/today/TodayPage";
import { getSection, SECTIONS, type SectionId } from "./sections";

/** Sections that are placeholders for now, with the stage they arrive in. */
const PLANNED: Partial<Record<SectionId, number>> = {
  calendar: 1,
  tasks: 1,
  habits: 3,
  stats: 4,
};

export function App() {
  const { t } = useTranslation();
  const [active, setActive] = useState<SectionId>("today");

  // Ctrl+1...7 switches sections
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return;
      const index = Number(e.key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < SECTIONS.length) {
        e.preventDefault();
        setActive(SECTIONS[index].id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="flex h-full">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:font-bold focus:text-ink focus:shadow-control"
      >
        {t("nav.skipToContent")}
      </a>
      <Sidebar active={active} onSelect={setActive} />
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 overflow-y-auto px-10 py-8 focus:outline-none">
        <SectionContent id={active} />
      </main>
    </div>
  );
}

function SectionContent({ id }: { id: SectionId }) {
  const { t } = useTranslation();
  switch (id) {
    case "today":
      return <TodayPage />;
    case "health":
      return <HealthPage />;
    case "settings":
      return <SettingsPage />;
    default:
      return (
        <>
          <PageHeader title={t(`nav.${id}`)} />
          <ComingSoon
            description={t(`sections.${id}`)}
            stage={PLANNED[id] ?? 1}
            color={getSection(id).color}
          />
        </>
      );
  }
}
