import { useState, type ReactNode } from "react";
import { CalendarClock, Languages, Tag, Tags } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card } from "../../components/ui/Card";
import { PageHeader } from "../../components/ui/PageHeader";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { eventCategoriesRepository } from "../../data/colorListRepository";
import { dayLabelTypesRepository } from "../../data/dayLabelsRepository";
import { useDayLabelTypes, useEventCategories } from "../../data/useQuery";
import { formatDate, formatTime } from "../../lib/format";
import { DATE_FORMATS, type AppSettings } from "../../settings/model";
import { useSettings } from "../../settings/SettingsProvider";
import { AppearanceCard } from "./AppearanceCard";
import { BackgroundCard } from "./BackgroundCard";
import { ColorListCard } from "./ColorListCard";
import { DataCard } from "./DataCard";
import { HealthCard } from "./HealthCard";

const COLOR = "var(--color-section-settings)";

export function SettingsPage() {
  const { t } = useTranslation();
  const { settings, updateSetting } = useSettings();
  const categories = useEventCategories();
  const labelTypes = useDayLabelTypes();
  const [error, setError] = useState<string | null>(null);

  const save = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setError(null);
    updateSetting(key, value).catch((err: unknown) => setError(String(err)));
  };

  const sample = new Date();

  return (
    <>
      <PageHeader title={t("settings.title")} />
      <div className="ui-settings grid max-w-3xl gap-6">
        <AppearanceCard save={save} />

        <Card title={t("settings.language")} icon={Languages} color={COLOR}>
          <SegmentedControl
            label={t("settings.language")}
            value={settings.language}
            onChange={(v) => save("language", v)}
            options={[
              { value: "ru", label: "Русский" },
              { value: "en", label: "English" },
            ]}
          />
        </Card>

        <Card title={t("settings.region")} icon={CalendarClock} color={COLOR}>
          <div className="grid gap-5">
            <Field label={t("settings.weekStart")}>
              <SegmentedControl
                label={t("settings.weekStart")}
                value={settings.weekStart}
                onChange={(v) => save("weekStart", v)}
                options={[
                  { value: 1, label: t("settings.monday") },
                  { value: 0, label: t("settings.sunday") },
                ]}
              />
            </Field>
            <Field label={t("settings.timeFormat")}>
              <SegmentedControl
                label={t("settings.timeFormat")}
                value={settings.timeFormat}
                onChange={(v) => save("timeFormat", v)}
                options={[
                  { value: "24h", label: t("settings.h24") },
                  { value: "12h", label: t("settings.h12") },
                ]}
              />
            </Field>
            <Field label={t("settings.dateFormat")}>
              <SegmentedControl
                label={t("settings.dateFormat")}
                value={settings.dateFormat}
                onChange={(v) => save("dateFormat", v)}
                options={DATE_FORMATS.map((f) => ({ value: f, label: f }))}
              />
            </Field>
            <p className="text-sm text-ink-muted tabular-nums">
              {t("settings.preview", {
                date: formatDate(sample, settings.dateFormat),
                time: formatTime(sample, settings.timeFormat),
              })}
            </p>
          </div>
        </Card>

        <ColorListCard
          title={t("settings.eventCategories")}
          icon={Tags}
          items={categories}
          repository={eventCategoriesRepository}
          emptyText={t("settings.eventCategoriesEmpty")}
          createTitle={t("calendar.newCategory")}
          deletedText={t("calendar.categoryDeleted")}
        />

        <ColorListCard
          title={t("settings.dayLabels")}
          icon={Tag}
          items={labelTypes}
          repository={dayLabelTypesRepository}
          emptyText={t("settings.dayLabelsEmpty")}
          createTitle={t("dayLabels.newType")}
          deletedText={t("dayLabels.typeDeleted")}
        />

        <HealthCard save={save} />

        <BackgroundCard save={save} onError={setError} />

        <DataCard />

        {error && (
          <p role="alert" className="rounded-control border-2 border-danger bg-surface px-4 py-3 font-semibold text-danger">
            {t("settings.saveError")}: {error}
          </p>
        )}
      </div>
    </>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">{label}</p>
      {children}
    </div>
  );
}
