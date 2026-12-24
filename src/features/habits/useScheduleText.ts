import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import type { HabitSchedule } from "../../data/habitsRepository";
import { weekdayName } from "../../lib/recurrenceText";
import { useSettings } from "../../settings/SettingsProvider";

/** "Every day", "Mon, Wed" or "3 times a week". */
export function useScheduleText(): (schedule: HabitSchedule) => string {
  const { t } = useTranslation();
  const { settings } = useSettings();
  return useCallback(
    (schedule) => {
      if (schedule.kind === "weekdays") return schedule.weekdays.map((d) => weekdayName(d, settings.language)).join(", ");
      if (schedule.kind === "weekly") return t("habits.perWeek", { count: schedule.times });
      return t("habits.schedules.daily");
    },
    [t, settings.language],
  );
}
