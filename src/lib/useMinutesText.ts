import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useSettings } from "../settings/SettingsProvider";

/** Minutes as "2 h 15 min", the same on every screen that sums up time. */
export function useMinutesText(): (minutes: number) => string {
  const { t } = useTranslation();
  const { language } = useSettings().settings;
  const number = useMemo(() => new Intl.NumberFormat(language), [language]);
  return useCallback(
    (minutes) => {
      // Minutes say nothing next to a hundred hours.
      const total = minutes >= 6000 ? Math.round(minutes / 60) * 60 : Math.round(minutes);
      const h = Math.floor(total / 60);
      const m = total % 60;
      if (h === 0) return t("stats.minutes", { n: m });
      return m === 0 ? t("stats.hours", { n: number.format(h) }) : t("stats.hoursMinutes", { h: number.format(h), m });
    },
    [t, number],
  );
}
