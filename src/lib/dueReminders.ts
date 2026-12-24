import { expandSeries, occurrenceKey, overlaps, type EventOccurrence, type EventSeries } from "../data/eventSeries";
import { addDays, addMinutesToInstant, fromInstant, toInstant } from "./time";

/** All-day events have no start time, so they are reminded about as if they started at 09:00. */
const ALL_DAY_START = "09:00";
/** After a long break only recent missed reminders are of any use. */
const MAX_LOOKBACK_MINUTES = 7 * 1440;

const time = (instant: string) => Date.parse(instant);

/** Where to continue from: the last check, but not from the future (the clock moved) and not too long ago. */
export function checkFrom(lastCheck: string | null, now: string): string {
  if (!lastCheck || Number.isNaN(time(lastCheck)) || time(lastCheck) > time(now)) return now;
  const oldest = addMinutesToInstant(now, -MAX_LOOKBACK_MINUTES);
  return time(lastCheck) < time(oldest) ? oldest : lastCheck;
}

/**
 * Occurrences with a reminder due after `since` and up to `now`, each once, soonest first.
 * Events that are already over are left out: they show up when the app was not running.
 */
export function dueReminders(list: EventSeries[], since: string, now: string, timeZone: string): EventOccurrence[] {
  const due = new Map<string, EventOccurrence>();
  const today = fromInstant(now, timeZone).date;

  for (const series of list) {
    const leads = new Set([...series.event.reminders, ...series.exceptions.flatMap((x) => x.changed?.reminders ?? [])]);
    for (const lead of leads) {
      // Only occurrences starting in this window can have this reminder due now.
      const from = addMinutesToInstant(since, lead);
      const to = addMinutesToInstant(now, lead);
      const range = {
        startInstant: from,
        endInstant: addMinutesToInstant(to, 1),
        startDate: fromInstant(from, timeZone).date,
        endDate: fromInstant(to, timeZone).date,
      };
      const single = { ...series.event, occurrenceDate: null };
      const found = series.event.rrule ? expandSeries(series, range) : overlaps(single, range) ? [single] : [];
      for (const o of found) {
        if (!o.reminders.includes(lead)) continue;
        const start = o.allDay ? toInstant(o.start, ALL_DAY_START, timeZone) : o.start;
        const over = o.allDay ? addDays(o.end, 1) <= today : time(o.end) <= time(now);
        if (!over && time(start) > time(from) && time(start) <= time(to)) due.set(occurrenceKey(o), o);
      }
    }
  }
  return [...due.values()].sort((a, b) => (a.start < b.start ? -1 : 1));
}
