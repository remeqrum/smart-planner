import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import type { EventOccurrence, EventSeries } from "../data/eventSeries";
import { eventsRepository } from "../data/eventsRepository";
import { useQuery } from "../data/useQuery";
import { configureBackground, notify, onHiddenToTray, onReminderTick } from "../lib/desktop";
import { checkFrom, dueReminders } from "../lib/dueReminders";
import { formatDateString, formatInstantTime } from "../lib/format";
import { addDays, fromInstant, nowInstant, systemTimeZone, todayDate } from "../lib/time";
import { useSettings } from "../settings/SettingsProvider";

const LAST_CHECK_KEY = "smart-planner.last-reminder-check";
const TRAY_NOTICE_KEY = "smart-planner.tray-notice-shown";
/** More reminders at once than this (after a break) come as one notification. */
const MAX_SEPARATE = 3;

/** Work that goes on while the window is hidden: reminders and the tray. Renders nothing. */
export function BackgroundTasks() {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const { closeToTray, dateFormat, timeFormat } = settings;
  const series = useQuery<EventSeries[] | null>(() => eventsRepository.listForReminders(), null, ["events"]);

  useEffect(() => {
    configureBackground({ enabled: closeToTray, openLabel: t("reminders.trayOpen"), quitLabel: t("reminders.trayQuit") }).catch(console.error);
  }, [closeToTray, t]);

  useEffect(
    () =>
      onHiddenToTray(() => {
        if (localStorage.getItem(TRAY_NOTICE_KEY)) return;
        localStorage.setItem(TRAY_NOTICE_KEY, "1");
        notify(t("reminders.trayTitle"), t("reminders.trayBody")).catch(console.error);
      }),
    [t],
  );

  useEffect(() => {
    if (!series) return;

    const describe = (e: EventOccurrence, timeZone: string) => {
      const today = todayDate(timeZone);
      const date = e.allDay ? e.start : fromInstant(e.start, timeZone).date;
      const day =
        date === today ? t("reminders.today") : date === addDays(today, 1) ? t("reminders.tomorrow") : formatDateString(date, dateFormat);
      const time = e.allDay ? t("calendar.allDay") : `${formatInstantTime(e.start, timeFormat)} - ${formatInstantTime(e.end, timeFormat)}`;
      return [`${day}, ${time}`, e.location].filter(Boolean).join("\n");
    };

    const check = () => {
      const now = nowInstant();
      const timeZone = systemTimeZone();
      const since = checkFrom(localStorage.getItem(LAST_CHECK_KEY), now);
      localStorage.setItem(LAST_CHECK_KEY, now);
      const due = dueReminders(series, since, now, timeZone);
      if (due.length > MAX_SEPARATE) {
        notify(t("reminders.several"), due.map((e) => e.title).join(", ")).catch(console.error);
      } else {
        for (const e of due) notify(e.title, describe(e, timeZone)).catch(console.error);
      }
    };

    check();
    return onReminderTick(check);
  }, [series, t, dateFormat, timeFormat]);

  return null;
}
