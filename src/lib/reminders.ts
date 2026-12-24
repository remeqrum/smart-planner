import type { TFunction } from "i18next";
import { nearestUnit } from "./leadTime";

export const TIMED_PRESETS = [0, 5, 10, 15, 30, 60, 120, 1440, 2880, 10080];
/** All-day events are reminded about at 09:00, a whole number of days before. */
export const ALL_DAY_PRESETS = [0, 1440, 2880, 10080];

/** "15 min before", "At the start", "On the day, 9:00". */
export function describeReminder(minutes: number, allDay: boolean, t: TFunction): string {
  if (minutes === 0) return t(allDay ? "reminders.onTheDay" : "reminders.atStart");
  const { amount, unit } = nearestUnit(minutes);
  return t(`reminders.${allDay ? "beforeAllDay" : "before"}`, { lead: t(`reminders.lead.${unit}`, { n: amount }) });
}
