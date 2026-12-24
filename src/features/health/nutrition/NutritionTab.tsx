import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { DiaryView } from "./DiaryView";
import { FoodsView } from "./FoodsView";
import { RecipesView } from "./RecipesView";
import { TargetsView } from "./TargetsView";

// The charts are only loaded when they are opened.
const AnalysisView = lazy(() => import("./AnalysisView").then((m) => ({ default: m.AnalysisView })));

const VIEWS = ["diary", "foods", "recipes", "targets", "analysis"] as const;
type View = (typeof VIEWS)[number];

export function NutritionTab() {
  const { t } = useTranslation();
  const [view, setView] = useState<View>("diary");
  return (
    <div className="grid grid-cols-1 gap-5">
      <SegmentedControl size="sm" label={t("nutrition.view")} value={view} onChange={setView} options={VIEWS.map((v) => ({ value: v, label: t(`nutrition.views.${v}`) }))} />
      {view === "diary" && <DiaryView onOpenTargets={() => setView("targets")} />}
      {view === "foods" && <FoodsView />}
      {view === "recipes" && <RecipesView />}
      {view === "targets" && <TargetsView />}
      {view === "analysis" && (
        <Suspense fallback={null}>
          <AnalysisView />
        </Suspense>
      )}
    </div>
  );
}
