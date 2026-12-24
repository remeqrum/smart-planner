import { describe, expect, it } from "vitest";
import { activityCalories } from "./activities";
import { NO_NUTRIENTS, type NutritionProfile } from "./nutrition";
import { adaptiveEstimate, dailyNutrition, finishedSpan, movingAverage, periodNutrition, smoothedWeights, suggestionDue, sumByDay, targetOn, type Target } from "./nutritionStats";
import { addDays } from "./time";

const food = (date: string, calories: number, protein: number | null = 10) => ({ ...NO_NUTRIENTS, date, calories, protein, fat: protein, carbs: protein });
const target = (startDate: string, calories: number): Target => ({ ...NO_NUTRIENTS, id: startDate, startDate, calories, protein: 100, water: 2000, source: "manual" });

describe("days", () => {
  it("leaves out today, which is not over", () => {
    expect(finishedSpan({ start: "2026-12-21", end: "2026-12-27" }, "2026-12-24").end).toBe("2026-12-23");
    expect(finishedSpan({ start: "2026-12-14", end: "2026-12-20" }, "2026-12-24").end).toBe("2026-12-20");
  });

  it("adds up the entries of a day", () => {
    const days = dailyNutrition([food("2026-12-02", 500), food("2026-12-01", 300), food("2026-12-02", 700, null)]);
    expect(days.map((d) => [d.date, d.values.calories, d.values.protein, d.incomplete])).toEqual([
      ["2026-12-01", 300, 10, 0],
      ["2026-12-02", 1200, 10, 1],
    ]);
  });

  it("finds the target of a day", () => {
    const targets = [target("2026-12-01", 2000), target("2026-12-10", 1800)];
    expect(targetOn(targets, "2026-11-30")).toBeNull();
    expect(targetOn(targets, "2026-12-09")?.calories).toBe(2000);
    expect(targetOn(targets, "2026-12-10")?.calories).toBe(1800);
  });
});

describe("periodNutrition", () => {
  const span = { start: "2026-12-07", end: "2026-12-13" };
  const days = dailyNutrition([food("2026-12-06", 9000), food("2026-12-07", 2000), food("2026-12-08", 2500), food("2026-12-09", 1500, null)]);
  const burned = new Map([["2026-12-08", 400]]);

  it("averages only the days with entries and compares with what was available", () => {
    const r = periodNutrition(days, new Map([["2026-12-07", 1000], ["2026-12-08", 2000]]), burned, [target("2026-12-01", 2000)], span);
    expect(r).toMatchObject({ days: 3, daysWithTarget: 3, daysWithin: 2, water: 1500, waterDays: 2 });
    expect(r.average).toMatchObject({ calories: 2000, protein: 10 });
    expect(r.target?.calories).toBe(2000);
    expect(r.burned).toBeCloseTo(400 / 3);
  });

  it("has nothing to say about an empty period", () => {
    expect(periodNutrition([], new Map(), burned, [], span)).toMatchObject({ days: 0, average: null, target: null, water: null, burned: 0 });
  });
});

describe("weights and averages", () => {
  it("smooths the weight, a gap counts as several days", () => {
    const daily = smoothedWeights([80, 81, 81, 81].map((value, i) => ({ date: addDays("2026-12-01", i), value })));
    const gap = smoothedWeights([{ date: "2026-12-01", value: 80 }, { date: "2026-12-04", value: 81 }]);
    expect(daily[1].value).toBeCloseTo(80.1);
    expect(gap[1].value).toBeCloseTo(daily[3].value);
  });

  it("averages the last days", () => {
    const days = [100, 200, 600].map((value, i) => ({ date: addDays("2026-12-01", i * 3), value }));
    expect(movingAverage(days, 7).map((d) => d.value)).toEqual([100, 150, 300]);
    expect(movingAverage(days, 4).map((d) => d.value)).toEqual([100, 150, 400]);
  });

  it("sums by day", () => {
    const items = [{ date: "a", n: 1 }, { date: "b", n: 2 }, { date: "a", n: 3 }];
    expect([...sumByDay(items, (i) => items[i].n)]).toEqual([["a", 4], ["b", 2]]);
  });
});

describe("adaptiveEstimate", () => {
  const today = "2026-12-24";
  const profile: NutritionProfile = { sex: "male", birthDate: "1996-05-10", height: 180, activity: "light", goal: "maintain", pace: 0 };
  const intake = (count: number, calories = 2200) => dailyNutrition(Array.from({ length: count }, (_, i) => food(addDays(today, -1 - i), calories)));
  // Loses exactly 1 kg in 14 days.
  const weights = [-14, -10, -7, -3, 0].map((d) => ({ date: addDays(today, d), value: 80 - (d + 14) / 14 }));

  it("finds the real expenditure", () => {
    const { result } = adaptiveEstimate({ today, profile, days: intake(14), burned: new Map(), weights });
    expect(result!.weightChange).toBeCloseTo(-1);
    expect(result!.expenditure).toBeCloseTo(2200 + 550);
    expect(result!.calories).toBe(2750);
  });

  it("leaves out what workouts burned, the target does not include them", () => {
    const burned = new Map([[addDays(today, -2), 700], [addDays(today, -5), 700], [today, 5000]]);
    const { result } = adaptiveEstimate({ today, profile, days: intake(12), burned, weights });
    expect(result!.averageBurned).toBeCloseTo(100);
    expect(result!.expenditure).toBeCloseTo(2650);
  });

  it("needs 10 days with entries and 4 weighings over a week", () => {
    expect(adaptiveEstimate({ today, profile, days: intake(9), burned: new Map(), weights })).toMatchObject({ loggedDays: 9, weighings: 5, result: null });
    expect(adaptiveEstimate({ today, profile, days: intake(14), burned: new Map(), weights: weights.slice(0, 3) }).result).toBeNull();
    const inARow = [-4, -3, -2, -1].map((d) => ({ date: addDays(today, d), value: 80 }));
    expect(adaptiveEstimate({ today, profile, days: intake(14), burned: new Map(), weights: inARow }).result).toBeNull();
  });

  it("does not count today and older days", () => {
    const days = dailyNutrition([food(today, 9000), food(addDays(today, -15), 9000), ...Array.from({ length: 10 }, (_, i) => food(addDays(today, -1 - i), 2000))]);
    expect(adaptiveEstimate({ today, profile, days, burned: new Map(), weights }).result!.averageIntake).toBe(2000);
  });

  it("keeps the safety rules", () => {
    const { result } = adaptiveEstimate({ today, profile: { ...profile, goal: "lose", pace: 1 }, days: intake(14, 1300), burned: new Map(), weights });
    expect(result).toMatchObject({ calories: 1770, limit: "bmr" });
  });

  it("suggests every two weeks and only a real change", () => {
    const current = target("2026-12-01", 2000);
    expect(suggestionDue(today, current, null, 2200)).toBe(true);
    expect(suggestionDue(today, current, null, 2030)).toBe(false);
    expect(suggestionDue(today, current, "2026-12-15", 2200)).toBe(false);
    expect(suggestionDue("2026-12-14", current, null, 2200)).toBe(false);
  });
});

describe("activityCalories", () => {
  it("counts only what comes on top of resting", () => {
    expect(activityCalories(3.5, 60, 80)).toBe(200);
    expect(activityCalories(1, 60, 80)).toBe(0);
  });
});
