import { CalendarDays, Dumbbell, ListChecks, Repeat, Salad } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { formatDate, formatLongDay } from "../../lib/format";
import { useSettings } from "../../settings/SettingsProvider";

const NUTRIENTS = [
  { key: "calories", color: "var(--color-section-today)" },
  { key: "protein", color: "var(--color-section-health)" },
  { key: "water", color: "var(--color-section-calendar)" },
] as const;

export function TodayPage() {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const now = new Date();

  return (
    <>
      <PageHeader
        title={formatLongDay(now, settings.language)}
        subtitle={formatDate(now, settings.dateFormat)}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card title={t("today.events")} icon={CalendarDays} color="var(--color-section-calendar)">
          <EmptyState text={t("today.eventsEmpty")} />
        </Card>
        <Card title={t("today.tasks")} icon={ListChecks} color="var(--color-section-tasks)">
          <EmptyState text={t("today.tasksEmpty")} />
        </Card>
        <Card title={t("today.habits")} icon={Repeat} color="var(--color-section-habits)">
          <EmptyState text={t("today.habitsEmpty")} />
        </Card>
        <Card title={t("today.workout")} icon={Dumbbell} color="var(--color-section-health)">
          <EmptyState text={t("today.workoutEmpty")} />
        </Card>
        <Card
          title={t("today.nutrition")}
          icon={Salad}
          color="var(--color-section-today)"
          className="xl:col-span-2"
        >
          <div className="mb-4 grid gap-2.5">
            {NUTRIENTS.map((n) => (
              <div key={n.key} className="grid grid-cols-[110px_1fr] items-center gap-3 text-sm">
                <span className="font-bold">{t(`today.${n.key}`)}</span>
                <div className="h-2.5 overflow-hidden rounded-full bg-line-soft">
                  <div className="h-full w-0 rounded-full" style={{ backgroundColor: n.color }} />
                </div>
              </div>
            ))}
          </div>
          <EmptyState text={t("today.nutritionEmpty")} />
        </Card>
      </div>
    </>
  );
}
