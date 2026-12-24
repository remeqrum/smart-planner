import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { ExercisesView } from "./ExercisesView";
import { JournalView } from "./JournalView";
import { PlansView } from "./PlansView";

// The charts are only loaded when they are opened.
const ProgressView = lazy(() => import("./ProgressView").then((m) => ({ default: m.ProgressView })));

const VIEWS = ["journal", "plans", "exercises", "progress"] as const;
type View = (typeof VIEWS)[number];

export function WorkoutsTab() {
  const { t } = useTranslation();
  const [view, setView] = useState<View>("journal");
  return (
    <div className="grid grid-cols-1 gap-5">
      <SegmentedControl size="sm" label={t("workouts.view")} value={view} onChange={setView} options={VIEWS.map((v) => ({ value: v, label: t(`workouts.views.${v}`) }))} />
      {view === "journal" && <JournalView />}
      {view === "plans" && <PlansView />}
      {view === "exercises" && <ExercisesView />}
      {view === "progress" && (
        <Suspense fallback={null}>
          <ProgressView />
        </Suspense>
      )}
    </div>
  );
}
