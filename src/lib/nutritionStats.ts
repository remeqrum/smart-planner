import { weekStartOf, type FirstDay } from "./habitStats";
import { goalCalories, KCAL_PER_KG, lacksMacros, mapNutrients, sumNutrients, type Nutrients, type NutritionProfile, type TargetLimit, type TargetValues } from "./nutrition";
import { addDays, daysBetween } from "./time";

/** Numbers behind the nutrition screens. Dates are local YYYY-MM-DD, ends are inclusive. */

export interface Target extends TargetValues {
  id: string;
  startDate: string;
  source: "profile" | "manual" | "adaptive";
}

/** The target that was valid on a day. `targets` go from the oldest to the newest. */
export function targetOn(targets: Target[], date: string): Target | null {
  return targets.filter((x) => x.startDate <= date).at(-1) ?? null;
}

export interface Dated {
  date: string;
}

export interface DayNutrition {
  date: string;
  values: Nutrients;
  /** Entries with calories only. */
  incomplete: number;
}

/** Totals of the days that have entries, the oldest first. */
export function dailyNutrition(entries: (Dated & Nutrients)[]): DayNutrition[] {
  const days = new Map<string, Nutrients[]>();
  for (const e of entries) {
    const day = days.get(e.date);
    if (day) day.push(e);
    else days.set(e.date, [e]);
  }
  return [...days]
    .map(([date, list]) => ({ date, values: sumNutrients(list), incomplete: list.filter(lacksMacros).length }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function sumByDay(items: Dated[], value: (index: number) => number): Map<string, number> {
  const days = new Map<string, number>();
  items.forEach(({ date }, i) => days.set(date, (days.get(date) ?? 0) + value(i)));
  return days;
}

/** A day is within the target when it is at most this far from the available calories. */
export const TOLERANCE = 0.1;

export interface PeriodNutrition {
  /** Days with entries, only they count for the averages. */
  days: number;
  average: Nutrients | null;
  /** Average targets of the same days, null when none of them had a target. */
  target: Nutrients | null;
  /** Average calories burned by workouts and activities on the same days. */
  burned: number;
  daysWithTarget: number;
  daysWithin: number;
  /** Days with water entries and their average. */
  waterDays: number;
  water: number | null;
}

const mean = (values: number[]) => (values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length);

/** Averages only count days that are over: at noon today would look like a day of fasting. */
export function finishedSpan({ start, end }: { start: string; end: string }, today: string): { start: string; end: string } {
  return { start, end: end < today ? end : addDays(today, -1) };
}

export function periodNutrition(days: DayNutrition[], water: Map<string, number>, burned: Map<string, number>, targets: Target[], span: { start: string; end: string }): PeriodNutrition {
  const inside = days.filter((d) => d.date >= span.start && d.date <= span.end);
  const withTarget = inside.flatMap((d) => {
    const target = targetOn(targets, d.date);
    return target ? [{ day: d, target, available: target.calories + (burned.get(d.date) ?? 0) }] : [];
  });
  const average = (list: Nutrients[]) => (list.length === 0 ? null : mapNutrients((key) => mean(list.flatMap((n) => n[key] ?? []))));
  const drunk = [...water].filter(([date]) => date >= span.start && date <= span.end).map(([, amount]) => amount);
  return {
    days: inside.length,
    average: average(inside.map((d) => d.values)),
    target: average(withTarget.map((x) => x.target)),
    burned: mean(inside.map((d) => burned.get(d.date) ?? 0)) ?? 0,
    daysWithTarget: withTarget.length,
    daysWithin: withTarget.filter(({ day, available }) => Math.abs(day.values.calories - available) <= available * TOLERANCE).length,
    waterDays: drunk.length,
    water: mean(drunk),
  };
}

export const weekOf = (date: string, firstDay: FirstDay) => {
  const start = weekStartOf(date, firstDay);
  return { start, end: addDays(start, 6) };
};

export interface Weighing {
  date: string;
  /** kg */
  value: number;
}

/** How much one day changes the smoothed weight. */
const SMOOTHING = 0.1;

/** Exponentially smoothed weight. A gap between the weighings counts as that many days. */
export function smoothedWeights(weights: Weighing[]): Weighing[] {
  let trend = 0;
  return weights.map((w, i) => {
    trend = i === 0 ? w.value : trend + (w.value - trend) * (1 - (1 - SMOOTHING) ** daysBetween(weights[i - 1].date, w.date));
    return { date: w.date, value: trend };
  });
}

/** Average of the days with entries among the `size` days up to each day with entries. */
export function movingAverage(days: { date: string; value: number }[], size: number): { date: string; value: number }[] {
  return days.map(({ date }) => {
    const first = addDays(date, 1 - size);
    return { date, value: mean(days.filter((d) => d.date >= first && d.date <= date).map((d) => d.value))! };
  });
}

/** Slope of the straight line that fits the weighings best, kg a day. */
function weightSlope(weights: Weighing[]): number {
  const points = weights.map((w) => ({ x: daysBetween(weights[0].date, w.date), y: w.value }));
  const x = mean(points.map((p) => p.x))!;
  const y = mean(points.map((p) => p.y))!;
  const spread = points.reduce((sum, p) => sum + (p.x - x) ** 2, 0);
  return spread === 0 ? 0 : points.reduce((sum, p) => sum + (p.x - x) * (p.y - y), 0) / spread;
}

export const ADAPTIVE = { days: 14, minLogged: 10, minWeighings: 4, /** Weighings of a few days in a row say nothing about two weeks. */ minSpan: 7, /** A smaller difference is noise. */ minChange: 50 } as const;

export interface AdaptiveEstimate {
  start: string;
  end: string;
  loggedDays: number;
  weighings: number;
  /** Null while there is not enough data. */
  result: {
    averageIntake: number;
    /** kg over the period. */
    weightChange: number;
    averageBurned: number;
    /** Real expenditure of a day without workouts and activities. */
    expenditure: number;
    calories: number;
    limit: TargetLimit | null;
  } | null;
}

interface AdaptiveInput {
  today: string;
  profile: NutritionProfile;
  days: DayNutrition[];
  burned: Map<string, number>;
  /** The oldest first. */
  weights: Weighing[];
}

/**
 * Real expenditure of the last two weeks: what was eaten minus what went into the body weight. The change of
 * weight is taken from the line through the weighings: the smoothed weight of the chart lags behind, so its
 * change over two weeks is too small.
 */
export function adaptiveEstimate({ today, profile, days, burned, weights }: AdaptiveInput): AdaptiveEstimate {
  // Today is not over yet.
  const end = addDays(today, -1);
  const start = addDays(end, 1 - ADAPTIVE.days);
  const logged = days.filter((d) => d.date >= start && d.date <= end);
  const weighed = weights.filter((w) => w.date >= start && w.date <= today);
  const estimate = { start, end, loggedDays: logged.length, weighings: weighed.length };
  const enough = logged.length >= ADAPTIVE.minLogged && weighed.length >= ADAPTIVE.minWeighings && daysBetween(weighed[0].date, weighed.at(-1)!.date) >= ADAPTIVE.minSpan;
  if (!enough) return { ...estimate, result: null };

  const averageIntake = mean(logged.map((d) => d.values.calories))!;
  const slope = weightSlope(weighed);
  let burnedTotal = 0;
  for (const [date, calories] of burned) if (date >= start && date <= end) burnedTotal += calories;
  const averageBurned = burnedTotal / ADAPTIVE.days;
  const expenditure = averageIntake - slope * KCAL_PER_KG - averageBurned;
  // Without a sensible result there is nothing to suggest, e.g. when most of the food was not logged.
  if (expenditure <= 0) return { ...estimate, result: null };
  return {
    ...estimate,
    result: { averageIntake, weightChange: slope * ADAPTIVE.days, averageBurned, expenditure, ...goalCalories(profile, weighed.at(-1)!.value, expenditure, today) },
  };
}

/** A new target is suggested two weeks after the last change or the last "no". */
export function suggestionDue(today: string, target: Target, declinedDate: string | null, suggested: number): boolean {
  const last = declinedDate && declinedDate > target.startDate ? declinedDate : target.startDate;
  return daysBetween(last, today) >= ADAPTIVE.days && Math.abs(suggested - target.calories) >= ADAPTIVE.minChange;
}
