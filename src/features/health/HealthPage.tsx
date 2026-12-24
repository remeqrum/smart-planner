import { lazy, Suspense, useId, useState, type KeyboardEvent } from "react";
import { Dumbbell, Ruler, Salad, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PageHeader } from "../../components/ui/PageHeader";
import { useSheet } from "../../theme/useSheet";
import { NutritionTab } from "./nutrition/NutritionTab";
import { WorkoutsTab } from "./workouts/WorkoutsTab";

// It draws charts, so it is only loaded when it is opened.
const BodyTab = lazy(() => import("./body/BodyTab").then((m) => ({ default: m.BodyTab })));

type HealthTab = "workouts" | "nutrition" | "body";

const TABS: readonly { id: HealthTab; icon: LucideIcon }[] = [
  { id: "workouts", icon: Dumbbell },
  { id: "nutrition", icon: Salad },
  { id: "body", icon: Ruler },
];

export function HealthPage() {
  const { t } = useTranslation();
  const [active, setActive] = useState<HealthTab>("workouts");
  const baseId = useId();
  const sheet = useSheet();

  // Arrow keys move between tabs (WAI-ARIA tabs pattern)
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const index = TABS.findIndex((tab) => tab.id === active);
    const next = (index + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length;
    setActive(TABS[next].id);
    document.getElementById(`${baseId}-tab-${TABS[next].id}`)?.focus();
  };

  const tabs = (
    <div role="tablist" aria-label={t("nav.health")} onKeyDown={onKeyDown} className={`flex ${sheet ? "gap-6" : "mb-6 gap-2"}`}>
      {TABS.map(({ id, icon: Icon }) => {
        const selected = id === active;
        return (
          <button
            key={id}
            id={`${baseId}-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${baseId}-panel`}
            tabIndex={selected ? 0 : -1}
            onClick={() => setActive(id)}
            className="ui-tab flex min-h-10 items-center gap-2 px-4 py-1"
          >
            <Icon size={18} strokeWidth={2.4} aria-hidden="true" />
            {t(`health.${id}`)}
          </button>
        );
      })}
    </div>
  );

  return (
    <>
      <PageHeader title={t("nav.health")} actions={sheet && tabs} />
      {!sheet && tabs}
      <div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-tab-${active}`}>
        {active === "workouts" && <WorkoutsTab />}
        {active === "nutrition" && <NutritionTab />}
        {active === "body" && (
          <Suspense fallback={null}>
            <BodyTab />
          </Suspense>
        )}
      </div>
    </>
  );
}
