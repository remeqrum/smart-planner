import { lazy, Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Sidebar } from "../components/Sidebar";
import { TopBar } from "../components/TopBar";
import { CalendarPage } from "../features/calendar/CalendarPage";
import { HabitsPage } from "../features/habits/HabitsPage";
import { HealthPage } from "../features/health/HealthPage";
import { SearchDialog } from "../features/search/SearchDialog";
import { SettingsPage } from "../features/settings/SettingsPage";
import { TasksPage } from "../features/tasks/TasksPage";
import { TodayPage } from "../features/today/TodayPage";
import { useSettings } from "../settings/SettingsProvider";
import { hasTopBar } from "../theme/catalog";
import { useEditors } from "./editors";
import { SECTIONS, type SectionId } from "./sections";

// The phrase parser and the charts are loaded when they are first needed.
const QuickEntryDialog = lazy(() => import("../features/quickEntry/QuickEntryDialog").then((m) => ({ default: m.QuickEntryDialog })));
const StatsPage = lazy(() => import("../features/stats/StatsPage").then((m) => ({ default: m.StatsPage })));

export function App() {
  const { t } = useTranslation();
  const editors = useEditors();
  const topBar = hasTopBar(useSettings().settings.themeStyle);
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

  const Navigation = topBar ? TopBar : Sidebar;
  // Sheets with a leaf on the left fill the window, every other screen has margins.
  const full = topBar && (active === "today" || active === "tasks");
  return (
    <div className={`flex h-full ${topBar ? "flex-col" : ""}`}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:font-semibold focus:text-ink focus:shadow-control"
      >
        {t("nav.skipToContent")}
      </a>
      <Navigation active={active} onSelect={setActive} onSearch={() => setSearching(true)} onQuickEntry={() => setQuickEntry(true)} />
      <main id="main" tabIndex={-1} className={`relative min-h-0 min-w-0 flex-1 focus:outline-none ${full ? "overflow-hidden" : `overflow-y-auto ${topBar ? "px-7 py-6" : "px-10 py-8"}`}`}>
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
    case "stats":
      return (
        <Suspense fallback={null}>
          <StatsPage />
        </Suspense>
      );
    case "settings":
      return <SettingsPage />;
  }
}
