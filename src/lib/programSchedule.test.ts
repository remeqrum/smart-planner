import { describe, expect, it } from "vitest";
import { nextMonday, scheduleProgram } from "./programSchedule";

const day = (week: number, weekday: number, templateId: string) => ({ id: `${week}-${weekday}`, week, weekday, templateId });

describe("scheduleProgram", () => {
  it("places a weekly schedule", () => {
    const program = { weeks: 2, cycleWeeks: 1, days: [day(1, 5, "C"), day(1, 1, "A"), day(1, 3, "B")] };
    // 2026-12-28 is a Monday.
    expect(scheduleProgram(program, "2026-12-28")).toEqual([
      { date: "2026-12-28", templateId: "A" },
      { date: "2026-12-30", templateId: "B" },
      { date: "2027-01-01", templateId: "C" },
      { date: "2027-01-04", templateId: "A" },
      { date: "2027-01-06", templateId: "B" },
      { date: "2027-01-08", templateId: "C" },
    ]);
  });

  it("alternates the weeks of a longer cycle", () => {
    const program = { weeks: 4, cycleWeeks: 2, days: [day(1, 1, "A"), day(1, 3, "B"), day(2, 1, "B"), day(2, 3, "A")] };
    expect(scheduleProgram(program, "2026-12-28").map((w) => w.templateId).join("")).toBe("ABBAABBA");
  });

  it("keeps the number of workouts when it starts in the middle of a week", () => {
    const program = { weeks: 2, cycleWeeks: 1, days: [day(1, 1, "A"), day(1, 3, "B"), day(1, 5, "C")] };
    const workouts = scheduleProgram(program, "2026-12-30");
    expect(workouts).toHaveLength(6);
    expect(workouts[0]).toEqual({ date: "2026-12-30", templateId: "B" });
    expect(workouts.at(-1)).toEqual({ date: "2027-01-11", templateId: "A" });
  });
});

it("nextMonday", () => {
  expect(nextMonday("2026-12-28")).toBe("2026-12-28");
  expect(nextMonday("2026-12-24")).toBe("2026-12-28");
  expect(nextMonday("2026-12-27")).toBe("2026-12-28");
});
