import { describe, expect, it } from "vitest";
import { adherence, daysSinceTrained, estimateCalories, exerciseProgress, metricOf, muscleSets, oneRepMax, sessionVolume, weeklyStats, type ExerciseFacts } from "./workoutStats";
import { NO_TARGETS, NO_VALUES, workoutStatus, type PlannedWorkout, type SetValues, type WorkoutSession, type WorkoutSet } from "./workouts";

let counter = 0;
const set = (values: Partial<SetValues>, done = true): WorkoutSet => ({ ...NO_VALUES, ...values, id: `s${++counter}`, done, planned: NO_TARGETS });
const session = (date: string, exercises: Record<string, WorkoutSet[]>, minutes: number | null = null): WorkoutSession => ({
  id: `session-${++counter}`,
  plannedId: null,
  title: "",
  date,
  location: "gym",
  minutes,
  note: "",
  calories: null,
  caloriesSource: null,
  exercises: Object.entries(exercises).map(([exerciseId, sets]) => ({ id: `e${++counter}`, exerciseId, note: "", sets })),
});
const planned = (date: string, sessionId: string | null = null): PlannedWorkout => ({
  id: `p${++counter}`,
  eventId: "",
  title: "",
  allDay: true,
  start: date,
  end: date,
  timeZone: "UTC",
  reminders: [],
  date,
  templateId: null,
  programId: null,
  seriesId: null,
  location: "gym",
  sessionId,
});

const EXERCISES = new Map<string, ExerciseFacts>([
  ["bench", { type: "weight", primary: ["chest"], secondary: ["triceps", "shoulders"], met: null, stretch: false }],
  ["pull-up", { type: "bodyweight", primary: ["back"], secondary: ["biceps"], met: null, stretch: false }],
  ["running", { type: "cardio", primary: ["quads"], secondary: [], met: 10, stretch: false }],
  ["chest-stretch", { type: "time", primary: ["chest"], secondary: [], met: null, stretch: true }],
]);

it("Epley", () => {
  expect(oneRepMax(100, 1)).toBe(100);
  expect(oneRepMax(100, 10)).toBeCloseTo(133.33, 2);
});

describe("metricOf", () => {
  const sets = [set({ weight: 60, reps: 10 }), set({ weight: 80, reps: 3 }), set({ weight: 200, reps: 1 }, false)];

  it("counts done sets only", () => {
    expect(metricOf("maxWeight", sets)).toBe(80);
    expect(metricOf("oneRepMax", sets)).toBeCloseTo(88, 5);
    expect(metricOf("volume", sets)).toBe(840);
    expect(metricOf("reps", sets)).toBe(10);
    expect(metricOf("totalReps", sets)).toBe(13);
  });

  it("measures cardio", () => {
    const run = [set({ seconds: 1500, distance: 5000 }), set({ seconds: 300 })];
    expect(metricOf("distance", run)).toBe(5000);
    expect(metricOf("time", run)).toBe(1800);
    expect(metricOf("pace", run)).toBe(0.3);
    expect(metricOf("speed", run)).toBeCloseTo(3.333, 3);
  });

  it("has no value without data", () => {
    expect(metricOf("volume", [])).toBeNull();
    expect(metricOf("pace", [set({ seconds: 60 })])).toBeNull();
  });
});

const sessions = [
  session("2026-12-23", { bench: [set({ weight: 70, reps: 5 }), set({ weight: 70, reps: 5 })], running: [set({ seconds: 600 })] }, 60),
  session("2026-12-16", { bench: [set({ weight: 65, reps: 5 })], "pull-up": [set({ reps: 8, weight: 10 }), set({ reps: 8 }, false)], "chest-stretch": [set({ seconds: 30 })] }, 45),
];

it("exerciseProgress goes from old to new", () => {
  expect(exerciseProgress(sessions, "bench", "maxWeight").map((p) => [p.date, p.value])).toEqual([
    ["2026-12-16", 65],
    ["2026-12-23", 70],
  ]);
});

it("muscleSets counts secondary muscles as half", () => {
  const totals = muscleSets(sessions, EXERCISES, { start: "2026-12-14", end: "2026-12-27" });
  expect(totals).toMatchObject({ chest: 3, triceps: 1.5, shoulders: 1.5, back: 1, biceps: 0.5, quads: 0 });
});

it("daysSinceTrained", () => {
  expect(daysSinceTrained(sessions, EXERCISES, "2026-12-24")).toMatchObject({ chest: 1, back: 8, biceps: 8, quads: null });
});

describe("weeks", () => {
  // Thursday.
  const today = "2026-12-24";
  const plan = [planned("2026-12-15"), planned("2026-12-16", "x"), planned("2026-12-23", "y"), planned("2026-12-24"), planned("2026-12-26")];

  it("sums workouts, volume and plan", () => {
    const weeks = weeklyStats(sessions, plan, EXERCISES, today, 3, 1);
    expect(weeks.map((w) => [w.start, w.workouts, w.done, w.planned, w.volume, w.minutes])).toEqual([
      ["2026-12-07", 0, 0, 0, 0, 0],
      ["2026-12-14", 1, 1, 2, 325, 45],
      ["2026-12-21", 1, 1, 1, 700, 60],
    ]);
  });

  it("adherence looks only at what is due", () => {
    expect(adherence(plan, { start: "2026-12-01", end: "2026-12-31" }, today)).toBeCloseTo(2 / 3);
    expect(adherence(plan, { start: "2026-12-25", end: "2026-12-31" }, today)).toBeNull();
  });

  it("status", () => {
    expect(plan.map((w) => workoutStatus(w, today))).toEqual(["missed", "done", "done", "planned", "planned"]);
  });
});

it("sessionVolume leaves out weight added to own weight", () => {
  expect(sessionVolume(sessions[1], EXERCISES)).toBe(325);
});

describe("estimateCalories", () => {
  it("strength training by duration", () => {
    expect(estimateCalories({ minutes: 60, exercises: [] }, EXERCISES, 80)).toBe(400);
  });

  it("cardio with its own MET", () => {
    expect(estimateCalories(session("2026-12-24", { running: [set({ seconds: 1800 })] }, 40), EXERCISES, 80)).toBe(400);
    // 10 minutes of running and 50 minutes of the rest.
    expect(estimateCalories(sessions[0], EXERCISES, 60)).toBe(350);
  });

  it("needs a duration", () => {
    expect(estimateCalories({ minutes: null, exercises: [] }, EXERCISES, 80)).toBeNull();
  });
});
