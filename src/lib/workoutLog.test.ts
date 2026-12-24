import { describe, expect, it } from "vitest";
import { exceedsPlan, lastResult, planWithLast, repeatSet, setsFromPlan, suggestNext } from "./workoutLog";
import { NO_TARGETS, NO_VALUES, type SessionExercise, type SetValues, type TemplateExercise, type WorkoutSession, type WorkoutSet } from "./workouts";

let counter = 0;
const id = () => `id-${++counter}`;
const STEPS = { weight: 2.5, reps: 1, percent: 5 };

const set = (values: Partial<SetValues>, planned: Partial<WorkoutSet["planned"]> = {}, done = true): WorkoutSet => ({ ...NO_VALUES, ...values, id: id(), done, planned: { ...NO_TARGETS, ...planned } });
const logged = (...sets: WorkoutSet[]): SessionExercise => ({ id: id(), exerciseId: "x", note: "", sets });
const session = (date: string, sessionId: string, exercise: SessionExercise): WorkoutSession => ({
  id: sessionId,
  plannedId: null,
  title: "",
  date,
  location: "gym",
  minutes: null,
  note: "",
  calories: null,
  caloriesSource: null,
  exercises: [exercise],
});

describe("suggestNext", () => {
  it("adds weight when all planned repetitions were done", () => {
    const done = logged(set({ weight: 60, reps: 8 }, { weight: 60, reps: 8 }), set({ weight: 60, reps: 9 }, { weight: 60, reps: 8 }));
    expect(suggestNext("weight", done, STEPS)).toEqual({ weight: 62.5 });
  });

  it("works when the plan has no weight", () => {
    expect(suggestNext("weight", logged(set({ weight: 40, reps: 10 }, { reps: 10 })), STEPS)).toEqual({ weight: 42.5 });
  });

  it("suggests nothing after a missed set, fewer repetitions or less weight", () => {
    const plan = { weight: 60, reps: 8 };
    expect(suggestNext("weight", logged(set({ weight: 60, reps: 8 }, plan), set({ weight: 60, reps: 8 }, plan, false)), STEPS)).toBeNull();
    expect(suggestNext("weight", logged(set({ weight: 60, reps: 7 }, plan)), STEPS)).toBeNull();
    expect(suggestNext("weight", logged(set({ weight: 55, reps: 8 }, plan)), STEPS)).toBeNull();
  });

  it("suggests nothing without a plan and ignores extra sets", () => {
    expect(suggestNext("weight", logged(set({ weight: 60, reps: 8 })), STEPS)).toBeNull();
    const withExtra = logged(set({ weight: 60, reps: 8 }, { reps: 8 }), set({ weight: 30, reps: 5 }, {}, false));
    expect(suggestNext("weight", withExtra, STEPS)).toEqual({ weight: 62.5 });
  });

  it("adds a repetition, time and distance", () => {
    expect(suggestNext("bodyweight", logged(set({ reps: 12 }, { reps: 12 }), set({ reps: 13 }, { reps: 12 })), STEPS)).toEqual({ reps: 13 });
    expect(suggestNext("time", logged(set({ seconds: 60 }, { seconds: 60 })), STEPS)).toEqual({ seconds: 65 });
    expect(suggestNext("time", logged(set({ seconds: 20 }, { seconds: 20 })), STEPS)).toEqual({ seconds: 25 });
    expect(suggestNext("cardio", logged(set({ seconds: 1800, distance: 5000 }, { distance: 5000 })), STEPS)).toEqual({ distance: 5300 });
    expect(suggestNext("cardio", logged(set({ seconds: 1800, distance: 4100 }, { seconds: 1800 })), STEPS)).toEqual({ seconds: 1920 });
  });

  it("always asks for more than was done", () => {
    for (const seconds of [1, 3, 21, 33, 58, 599, 601, 1234]) {
      expect(suggestNext("time", logged(set({ seconds }, { seconds })), { ...STEPS, percent: 1 })!.seconds).toBeGreaterThan(seconds);
    }
  });
});

it("exceedsPlan", () => {
  expect(exceedsPlan({ weight: 62.5 }, { ...NO_VALUES, weight: 60 })).toBe(true);
  expect(exceedsPlan({ weight: 62.5 }, { ...NO_VALUES, weight: 62.5 })).toBe(false);
  expect(exceedsPlan({ weight: 62.5 }, NO_VALUES)).toBe(true);
});

describe("lastResult", () => {
  const a = session("2026-12-01", "a", logged(set({ reps: 1 })));
  const b = session("2026-12-05", "b", logged(set({ reps: 2 })));
  const c = session("2026-12-05", "c", logged(set({ reps: 3 }, {}, false)));
  const sessions = [c, b, a];

  it("finds the last workout with done sets", () => {
    expect(lastResult(sessions, "x", { date: "2026-12-10" })?.date).toBe("2026-12-05");
    expect(lastResult(sessions, "x", { date: "2026-12-04" })?.date).toBe("2026-12-01");
    expect(lastResult(sessions, "other", { date: "2026-12-10" })).toBeNull();
  });

  it("does not compare a workout with itself or with later ones", () => {
    expect(lastResult(sessions, "x", { date: "2026-12-05", sessionId: "b" })?.date).toBe("2026-12-01");
    expect(lastResult(sessions, "x", { date: "2026-12-05", sessionId: "c" })?.date).toBe("2026-12-05");
    expect(lastResult(sessions, "x", { date: "2026-12-01", sessionId: "a" })).toBeNull();
  });
});

describe("filling in sets", () => {
  const plan: TemplateExercise = { ...NO_VALUES, id: "t", exerciseId: "x", sets: 3, reps: 8, rest: 90, note: "" };

  it("takes the weight of the last time when the plan has none", () => {
    const last = logged(set({ weight: 50, reps: 8 }), set({ weight: 55, reps: 6 }), set({ weight: 99 }, {}, false));
    const sets = setsFromPlan(plan, last, id);
    expect(sets.map((s) => [s.weight, s.reps, s.done])).toEqual([
      [50, 8, false],
      [55, 8, false],
      [55, 8, false],
    ]);
    expect(sets[0].planned).toEqual({ ...NO_TARGETS, reps: 8 });
    expect(planWithLast({ ...plan, weight: 70 }, last).weight).toBe(70);
    expect(planWithLast(plan, null).weight).toBeNull();
  });

  it("repeats the last set without its plan", () => {
    const first = set({ weight: 50, reps: 8 }, { reps: 8 });
    expect(repeatSet([first], "new")).toEqual({ ...first, id: "new", planned: NO_TARGETS });
    expect(repeatSet([], "new")).toMatchObject({ id: "new", done: false, reps: null });
  });
});
