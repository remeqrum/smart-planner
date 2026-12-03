import { useId, useState, type KeyboardEvent } from "react";
import { Dumbbell, Ruler, Salad, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ComingSoon } from "../../components/ComingSoon";
import { PageHeader } from "../../components/ui/PageHeader";

type HealthTab = "workouts" | "nutrition" | "body";

const TABS: readonly { id: HealthTab; icon: LucideIcon; stage: number }[] = [
  { id: "workouts", icon: Dumbbell, stage: 5 },
  { id: "nutrition", icon: Salad, stage: 6 },
  { id: "body", icon: Ruler, stage: 5 },
];

export function HealthPage() {
  const { t } = useTranslation();
  const [active, setActive] = useState<HealthTab>("workouts");
  const baseId = useId();
  const current = TABS.find((tab) => tab.id === active) ?? TABS[0];

  // Arrow keys move between tabs (WAI-ARIA tabs pattern)
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const index = TABS.findIndex((tab) => tab.id === active);
    const next = (index + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length;
    setActive(TABS[next].id);
    document.getElementById(`${baseId}-tab-${TABS[next].id}`)?.focus();
  };

  return (
    <>
      <PageHeader title={t("nav.health")} />
      <div role="tablist" aria-label={t("nav.health")} onKeyDown={onKeyDown} className="mb-6 flex gap-2">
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
              className={`flex cursor-pointer items-center gap-2 rounded-clay border-2 px-4 py-2 font-bold transition-[background-color,box-shadow] duration-150 ease-out ${
                selected
                  ? "border-line bg-surface text-ink shadow-clay-sm"
                  : "border-transparent text-ink-muted hover:bg-surface/70 hover:text-ink"
              }`}
            >
              <Icon size={18} strokeWidth={2.4} aria-hidden="true" />
              {t(`health.${id}`)}
            </button>
          );
        })}
      </div>
      <div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-tab-${active}`}>
        <ComingSoon
          description={t(`sections.${current.id}`)}
          stage={current.stage}
          color="var(--color-section-health)"
        />
      </div>
    </>
  );
}
