import { occurrencesBetween } from "./recurrence";
import { addDays, daysBetween } from "./time";
import { weekStartOf } from "./habitStats";
import type { Program } from "./workouts";

const WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

export const MAX_PROGRAM_WEEKS = 52;

export interface ScheduledWorkout {
  date: string;
  templateId: string;
}

/**
 * Dates of the workouts of a program that starts on a date. The weeks of the schedule start on Monday,
 * so from the middle of a week the first workouts are the ones of the rest of that week.
 */
export function scheduleProgram(program: Pick<Program, "weeks" | "cycleWeeks" | "days">, startDate: string): ScheduledWorkout[] {
  const monday = weekStartOf(startDate, 1);
  const end = addDays(startDate, program.weeks * 7 - 1);
  return program.days
    .flatMap(({ week, weekday, templateId }) => {
      const first = addDays(monday, (week - 1) * 7 + weekday - 1);
      const rule = `FREQ=WEEKLY;INTERVAL=${program.cycleWeeks};BYDAY=${WEEKDAYS[weekday - 1]}`;
      return occurrencesBetween(rule, first, startDate, end).map((date) => ({ date, templateId }));
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** The next Monday, or today when it is one. */
export function nextMonday(today: string): string {
  const monday = weekStartOf(today, 1);
  return daysBetween(monday, today) === 0 ? today : addDays(monday, 7);
}
