import type { Habit } from "../data/habitsRepository";
import { weekdayOf } from "./recurrence";
import { addDays, daysBetween } from "./time";

/** Streaks and completion of habits. Dates are local YYYY-MM-DD, weeks start on the user's first day. */

export type FirstDay = 0 | 1;

export function weekStartOf(date: string, firstDay: FirstDay): string {
  const weekday = weekdayOf(date);
  return addDays(date, -(firstDay === 1 ? weekday - 1 : weekday % 7));
}

/** The habit is meant to be done on this day. An "N times a week" habit can be done on any day. */
export function isScheduled(habit: Habit, date: string): boolean {
  if (date < habit.startDate) return false;
  return habit.schedule.kind !== "weekdays" || habit.schedule.weekdays.includes(weekdayOf(date));
}

/** Full weeks of dates, the last one contains today. */
export function heatmapWeeks(today: string, firstDay: FirstDay, count: number): string[][] {
  const first = addDays(weekStartOf(today, firstDay), -7 * (count - 1));
  return Array.from({ length: count }, (_, week) => Array.from({ length: 7 }, (_, day) => addDays(first, week * 7 + day)));
}

/** How often the habit was done in the week that starts on `week`. */
export function doneInWeek(done: ReadonlySet<string>, week: string): number {
  let count = 0;
  for (let i = 0; i < 7; i++) if (done.has(addDays(week, i))) count++;
  return count;
}

export interface HabitStats {
  /** In days the habit was scheduled, or in weeks for an "N times a week" habit. */
  current: number;
  best: number;
  unit: "days" | "weeks";
  /** Share of the plan done over the last 30 days (or 5 weeks), 0 to 1. Null while there is no plan yet. */
  rate: number | null;
}

const RATE_DAYS = 30;
const RATE_WEEKS = 5;

/**
 * One item of the plan: a scheduled day, or a week. An open one (today, this week) counts once it is
 * done, and until then it neither breaks the streak nor lowers the rate.
 */
interface PlanItem {
  reached: boolean;
  share: number;
  open: boolean;
  /** Missed before the start date: breaks the streak, but does not lower the rate. */
  early?: boolean;
}

function dayPlan(habit: Habit, done: ReadonlySet<string>, from: string, today: string): PlanItem[] {
  const items: PlanItem[] = [];
  for (let date = from; date <= today; date = addDays(date, 1)) {
    if (!isScheduled({ ...habit, startDate: from }, date)) continue;
    const reached = done.has(date);
    items.push({ reached, share: reached ? 1 : 0, open: date === today, early: date < habit.startDate });
  }
  return items;
}

function weekPlan(times: number, startDate: string, done: ReadonlySet<string>, from: string, today: string, firstDay: FirstDay): PlanItem[] {
  const items: PlanItem[] = [];
  const thisWeek = weekStartOf(today, firstDay);
  for (let week = weekStartOf(from, firstDay); week <= thisWeek; week = addDays(week, 7)) {
    const count = doneInWeek(done, week);
    const daysLeft = 7 - Math.max(0, daysBetween(week, startDate));
    // A habit started on Friday cannot be done five times that week.
    const target = daysLeft <= 0 ? times : Math.min(times, daysLeft);
    items.push({ reached: count >= target, share: Math.min(1, count / target), open: week === thisWeek, early: daysLeft <= 0 });
  }
  return items;
}

export function habitStats(habit: Habit, done: ReadonlySet<string>, today: string, firstDay: FirstDay): HabitStats {
  let from = habit.startDate;
  for (const date of done) if (date < from) from = date;

  const { schedule } = habit;
  const weekly = schedule.kind === "weekly";
  const plan = weekly ? weekPlan(schedule.times, habit.startDate, done, from, today, firstDay) : dayPlan(habit, done, from, today);

  let best = 0;
  let run = 0;
  for (const item of plan) {
    if (item.reached) run++;
    else if (!item.open) run = 0;
    best = Math.max(best, run);
  }

  const counts = (item: PlanItem) => item.reached || !(item.open || item.early);
  const recent = weekly
    ? plan.filter(counts).slice(-RATE_WEEKS)
    : dayPlan(habit, done, from < addDays(today, 1 - RATE_DAYS) ? addDays(today, 1 - RATE_DAYS) : from, today).filter(counts);
  const rate = recent.length === 0 ? null : recent.reduce((sum, item) => sum + item.share, 0) / recent.length;
  return { current: run, best, unit: weekly ? "weeks" : "days", rate };
}

/** Share of the plan done between two dates, 0 to 1. Null when nothing was planned. Days ahead do not count. */
export function habitRate(habit: Habit, done: ReadonlySet<string>, start: string, end: string, today: string, firstDay: FirstDay): number | null {
  const last = end < today ? end : today;
  const from = start > habit.startDate ? start : habit.startDate;
  if (last < from) return null;
  const { schedule } = habit;
  const weekly = schedule.kind === "weekly";
  const items = weekly ? weekPlan(schedule.times, habit.startDate, done, from, last, firstDay) : dayPlan(habit, done, from, last);
  // The day or week that still goes on counts once it is reached.
  const finished = weekly ? weekStartOf(last, firstDay) < weekStartOf(today, firstDay) : last < today;
  const counted = items.filter((item) => item.reached || !item.open || finished);
  return counted.length === 0 ? null : counted.reduce((sum, item) => sum + item.share, 0) / counted.length;
}

/**
 * What to show on Today: scheduled habits, and "N times a week" ones until the week's goal is
 * reached. Anything done today stays visible so it can be unchecked.
 */
export function isDueToday(habit: Habit, done: ReadonlySet<string>, today: string, firstDay: FirstDay): boolean {
  if (done.has(today)) return true;
  if (!isScheduled(habit, today)) return false;
  return habit.schedule.kind !== "weekly" || doneInWeek(done, weekStartOf(today, firstDay)) < habit.schedule.times;
}
