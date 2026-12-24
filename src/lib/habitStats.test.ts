import { describe, expect, it } from "vitest";
import type { Habit, HabitSchedule } from "../data/habitsRepository";
import { habitRate, habitStats, heatmapWeeks, isDueToday, weekStartOf } from "./habitStats";
import { addDays } from "./time";

const TODAY = "2026-12-24"; // a Thursday
const habit = (schedule: HabitSchedule, startDate = "2026-12-01"): Habit => ({ id: "h", name: "Read", color: "#22c55e", schedule, startDate });
const days = (from: string, count: number) => new Set(Array.from({ length: count }, (_, i) => addDays(from, i)));
const daily: HabitSchedule = { kind: "daily" };

describe("weeks", () => {
  it("knows week starts", () => {
    expect(weekStartOf(TODAY, 1)).toBe("2026-12-21");
    expect(weekStartOf(TODAY, 0)).toBe("2026-12-20");
    expect(weekStartOf("2026-12-20", 1)).toBe("2026-12-14");
    expect(weekStartOf("2026-12-20", 0)).toBe("2026-12-20");
  });
});

describe("heatmapWeeks", () => {
  it("ends with the current week", () => {
    const weeks = heatmapWeeks(TODAY, 1, 3);
    expect(weeks.map((w) => w[0])).toEqual(["2026-12-07", "2026-12-14", "2026-12-21"]);
    expect(weeks[2]).toHaveLength(7);
    expect(weeks[2]).toContain(TODAY);
  });
});

describe("habitStats", () => {
  it("is empty for a new habit", () => {
    expect(habitStats(habit(daily, TODAY), new Set(), TODAY, 1)).toEqual({ current: 0, best: 0, unit: "days", rate: null });
  });

  it("keeps the streak while today is not done yet", () => {
    const done = days("2026-12-19", 5); // up to yesterday
    expect(habitStats(habit(daily, "2026-12-19"), done, TODAY, 1)).toMatchObject({ current: 5, best: 5, rate: 1 });
    done.add(TODAY);
    expect(habitStats(habit(daily, "2026-12-19"), done, TODAY, 1)).toMatchObject({ current: 6, best: 6, rate: 1 });
  });

  it("breaks the streak on a missed day and remembers the best one", () => {
    const done = new Set([...days("2026-12-01", 10), "2026-12-22", "2026-12-23"]);
    const stats = habitStats(habit(daily), done, TODAY, 1);
    expect(stats).toMatchObject({ current: 2, best: 10 });
    expect(stats.rate).toBeCloseTo(12 / 23);
  });

  it("skips days that are not scheduled", () => {
    const schedule: HabitSchedule = { kind: "weekdays", weekdays: [1, 3] };
    const done = new Set(["2026-12-14", "2026-12-16", "2026-12-21", "2026-12-23"]);
    expect(habitStats(habit(schedule, "2026-12-14"), done, TODAY, 1)).toMatchObject({ current: 4, best: 4, rate: 1 });
  });

  it("counts days marked before the start date", () => {
    const done = days("2026-12-20", 4);
    expect(habitStats(habit(daily, "2026-12-22"), done, TODAY, 1)).toMatchObject({ current: 4, best: 4, rate: 1 });
  });

  it("breaks the streak on days missed before the start date, without lowering the rate", () => {
    const done = new Set(["2026-12-18", "2026-12-23", TODAY]);
    expect(habitStats(habit(daily, "2026-12-23"), done, TODAY, 1)).toMatchObject({ current: 2, best: 2, rate: 1 });
  });

  it("looks at the last 30 days for the rate", () => {
    const done = days("2026-01-01", 200);
    expect(habitStats(habit(daily, "2026-01-01"), done, TODAY, 1)).toMatchObject({ current: 0, best: 200, rate: 0 });
  });

  it("counts weeks for N times a week, with an unfinished week open", () => {
    const schedule: HabitSchedule = { kind: "weekly", times: 2 };
    const done = new Set(["2026-12-08", "2026-12-10", "2026-12-15", "2026-12-20", "2026-12-21"]);
    expect(habitStats(habit(schedule, "2026-12-07"), done, TODAY, 1)).toEqual({ current: 2, best: 2, unit: "weeks", rate: 1 });
    done.add(TODAY);
    expect(habitStats(habit(schedule, "2026-12-07"), done, TODAY, 1)).toMatchObject({ current: 3, best: 3 });
  });

  it("asks less of the week the habit started in", () => {
    const schedule: HabitSchedule = { kind: "weekly", times: 5 };
    const done = new Set(["2026-12-19", "2026-12-20"]);
    expect(habitStats(habit(schedule, "2026-12-19"), done, TODAY, 1)).toMatchObject({ current: 1, rate: 1 });
  });

  it("gives a partial share for an unfinished past week", () => {
    const schedule: HabitSchedule = { kind: "weekly", times: 4 };
    expect(habitStats(habit(schedule, "2026-12-14"), new Set(["2026-12-14"]), TODAY, 1)).toMatchObject({ current: 0, best: 0, rate: 0.25 });
  });
});

describe("isDueToday", () => {
  it("follows the schedule", () => {
    expect(isDueToday(habit(daily), new Set(), TODAY, 1)).toBe(true);
    expect(isDueToday(habit(daily, "2026-12-25"), new Set(), TODAY, 1)).toBe(false);
    expect(isDueToday(habit({ kind: "weekdays", weekdays: [4] }), new Set(), TODAY, 1)).toBe(true);
    expect(isDueToday(habit({ kind: "weekdays", weekdays: [5] }), new Set(), TODAY, 1)).toBe(false);
  });

  it("hides a weekly habit once the goal is reached, unless it was done today", () => {
    const h = habit({ kind: "weekly", times: 2 });
    expect(isDueToday(h, new Set(["2026-12-21"]), TODAY, 1)).toBe(true);
    expect(isDueToday(h, new Set(["2026-12-21", "2026-12-22"]), TODAY, 1)).toBe(false);
    expect(isDueToday(h, new Set(["2026-12-21", TODAY]), TODAY, 1)).toBe(true);
  });
});

describe("habitRate", () => {
  const daily = habit({ kind: "daily" }, "2026-07-01");

  it("counts planned days up to today", () => {
    const done = new Set(["2026-07-01", "2026-07-02"]);
    // Today is not over yet.
    expect(habitRate(daily, done, "2026-07-01", "2026-07-31", "2026-07-05", 1)).toBe(0.5);
    expect(habitRate(daily, done, "2026-07-01", "2026-07-05", "2026-07-20", 1)).toBe(0.4);
  });

  it("counts weeks of an N times a week habit", () => {
    // The week of Monday 29 June is full, the one of 6 July goes on.
    const twice = habit({ kind: "weekly", times: 2 }, "2026-06-29");
    const done = new Set(["2026-06-29", "2026-07-02", "2026-07-06"]);
    expect(habitRate(twice, done, "2026-06-29", "2026-07-31", "2026-07-08", 1)).toBe(1);
    expect(habitRate(twice, done, "2026-06-29", "2026-07-07", "2026-07-08", 1)).toBe(1);
    expect(habitRate(twice, done, "2026-06-29", "2026-07-12", "2026-07-20", 1)).toBe(0.75);
  });

  it("has no rate before the habit started or in the future", () => {
    expect(habitRate(daily, new Set(), "2026-06-01", "2026-06-30", "2026-07-05", 1)).toBeNull();
    expect(habitRate(daily, new Set(), "2026-08-01", "2026-08-31", "2026-07-05", 1)).toBeNull();
  });
});
