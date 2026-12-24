import { lazy, Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ComingSoon } from "../components/ComingSoon";
import { Sidebar } from "../components/Sidebar";
import { PageHeader } from "../components/ui/PageHeader";
import { CalendarPage } from "../features/calendar/CalendarPage";
import { HabitsPage } from "../features/habits/HabitsPage";
import { HealthPage } from "../features/health/HealthPage";
import { SearchDialog } from "../features/search/SearchDialog";
import { SettingsPage } from "../features/settings/SettingsPage";
import { TasksPage } from "../features/tasks/TasksPage";
import { TodayPage } from "../features/today/TodayPage";
import { useEditors } from "./editors";
import { getSection, SECTIONS, type SectionId } from "./sections";

// The phrase parser and the charts are loaded when they are first needed.
const QuickEntryDialog = lazy(() => import("../features/quickEntry/QuickEntryDialog").then((m) => ({ default: m.QuickEntryDialog })));

/** Sections that are placeholders for now, with the stage they arrive in. */
const PLANNED: Partial<Record<SectionId, number>> = {
  stats: 4,
};

export function App() {
  const { t } = useTranslation();
  const editors = useEditors();
  const [active, setActive] = useState<SectionId>("today");
  const [searching, setSearching] = useState(false);
  const [quickEntry, setQuickEntry] = useState(false);

  // Ctrl+1...7 switches sections, Ctrl+K searches, Ctrl+E opens quick entry, Ctrl+N creates an event or a task.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return;
      if (document.querySelector("dialog[open]")) return;
      const index = Number(e.key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < SECTIONS.length) {
        setActive(SECTIONS[index].id);
      } else if (e.code === "KeyK") {
        setSearching(true);
      } else if (e.code === "KeyE") {
        setQuickEntry(true);
      } else if (e.code === "KeyN") {
        if (active === "calendar") editors.newEvent();
        else editors.newTask();
      } else {
        return;
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, editors]);

  // A file dropped past the attachments field must not replace the app with that file.
  useEffect(() => {
    const ignore = (e: DragEvent) => {
      if (!e.defaultPrevented && e.dataTransfer?.types.includes("Files")) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "none";
      }
    };
    window.addEventListener("dragover", ignore);
    window.addEventListener("drop", ignore);
    return () => {
      window.removeEventListener("dragover", ignore);
      window.removeEventListener("drop", ignore);
    };
  }, []);

  return (
    <div className="flex h-full">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:font-bold focus:text-ink focus:shadow-control"
      >
        {t("nav.skipToContent")}
      </a>
      <Sidebar active={active} onSelect={setActive} onSearch={() => setSearching(true)} onQuickEntry={() => setQuickEntry(true)} />
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 overflow-y-auto px-10 py-8 focus:outline-none">
        <SectionContent id={active} />
      </main>
      {searching && <SearchDialog onClose={() => setSearching(false)} />}
      {quickEntry && (
        <Suspense fallback={null}>
          <QuickEntryDialog onClose={() => setQuickEntry(false)} />
        </Suspense>
      )}
    </div>
  );
}

function SectionContent({ id }: { id: SectionId }) {
  const { t } = useTranslation();
  switch (id) {
    case "today":
      return <TodayPage />;
    case "calendar":
      return <CalendarPage />;
    case "tasks":
      return <TasksPage />;
    case "habits":
      return <HabitsPage />;
    case "health":
      return <HealthPage />;
    case "settings":
      return <SettingsPage />;
    default:
      return (
        <>
          <PageHeader title={t(`nav.${id}`)} />
          <ComingSoon description={t(`sections.${id}`)} stage={PLANNED[id] ?? 1} color={getSection(id).color} />
        </>
      );
  }
}
