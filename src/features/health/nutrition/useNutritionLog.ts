import { useMemo } from "react";
import { foodLogRepository, type ActivityEntry, type FoodEntry, type WaterEntry } from "../../../data/foodLogRepository";
import { useMeasurements, useQuery, useSessions } from "../../../data/useQuery";
import { dailyNutrition, sumByDay, type Weighing } from "../../../lib/nutritionStats";

const NO_ENTRIES: FoodEntry[] = [];
const NO_WATER: WaterEntry[] = [];
const NO_ACTIVITIES: ActivityEntry[] = [];

/** Food, water and burned calories of the days in between, both included. */
export function useNutritionLog(start: string, end: string) {
  const key = `${start} ${end}`;
  const entries = useQuery(() => foodLogRepository.listEntries(start, end), NO_ENTRIES, ["foodLog"], key);
  const water = useQuery(() => foodLogRepository.listWater(start, end), NO_WATER, ["water"], key);
  const activities = useQuery(() => foodLogRepository.listActivities(start, end), NO_ACTIVITIES, ["activities"], key);
  const allSessions = useSessions();

  return useMemo(() => {
    const sessions = allSessions.filter((s) => s.date >= start && s.date <= end);
    const spent = [...sessions, ...activities];
    return {
      entries,
      water,
      activities,
      sessions,
      days: dailyNutrition(entries),
      waterByDay: sumByDay(water, (i) => water[i].amount),
      /** Calories of workouts and activities by day. */
      burned: sumByDay(spent, (i) => spent[i].calories ?? 0),
    };
  }, [entries, water, activities, allSessions, start, end]);
}

/** Weighings in kg, the oldest first. */
export function useWeights(): Weighing[] {
  const measurements = useMeasurements();
  return useMemo(() => measurements.filter((m) => m.type === "weight"), [measurements]);
}
