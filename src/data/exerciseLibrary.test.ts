import { describe, expect, it } from "vitest";
import { EQUIPMENT, EXERCISE_LOCATIONS, EXERCISE_TYPES, MUSCLES } from "../lib/workouts";
import { EXERCISE_LIBRARY, libraryId } from "./exerciseLibrary";

/** Used by the built-in programs. */
const REQUIRED_KEYS = `
  back-squat front-squat goblet-squat bodyweight-squat leg-press leg-extension lying-leg-curl romanian-deadlift
  deadlift dumbbell-romanian-deadlift walking-lunge reverse-lunge bulgarian-split-squat step-up hip-thrust
  glute-bridge standing-calf-raise seated-calf-raise bodyweight-calf-raise bench-press incline-bench-press
  dumbbell-bench-press incline-dumbbell-press chest-fly-machine cable-crossover dips push-up incline-push-up
  knee-push-up overhead-press dumbbell-shoulder-press lateral-raise rear-delt-fly face-pull barbell-row dumbbell-row
  seated-cable-row lat-pulldown pull-up assisted-pull-up barbell-curl dumbbell-curl hammer-curl triceps-pushdown
  overhead-triceps-extension skull-crusher plank side-plank dead-bug bird-dog crunch hanging-knee-raise cable-crunch
  back-extension superman band-row band-pulldown band-chest-press band-shoulder-press band-lateral-raise
  band-pull-apart band-face-pull band-curl band-triceps-extension band-squat band-romanian-deadlift band-hip-thrust
  band-lateral-walk band-good-morning jumping-jacks high-knees mountain-climbers burpees squat-jumps skater-jumps
  plank-jacks shadow-boxing running walking treadmill cycling stationary-bike rowing-machine elliptical jump-rope
`.trim().split(/\s+/);

/** Keys of the exercises that break a rule, so a failure names them. */
const failing = (ok: (exercise: (typeof EXERCISE_LIBRARY)[number]) => boolean) => EXERCISE_LIBRARY.filter((e) => !ok(e)).map((e) => e.key);

const isUnique = (values: string[]) => new Set(values).size === values.length;

describe("exercise library", () => {
  it("has a sensible size and numbers without gaps", () => {
    expect(EXERCISE_LIBRARY.length).toBeGreaterThanOrEqual(100);
    expect(EXERCISE_LIBRARY.length).toBeLessThanOrEqual(150);
    expect(EXERCISE_LIBRARY.map((e) => e.number)).toEqual(EXERCISE_LIBRARY.map((_, index) => index + 1));
    expect(libraryId(7)).toBe("e8e2c15e-0000-4000-8000-000000000007");
  });

  it("has unique keys and names", () => {
    expect(failing((e) => /^[a-z]+(-[a-z]+)*$/.test(e.key))).toEqual([]);
    expect(isUnique(EXERCISE_LIBRARY.map((e) => e.key))).toBe(true);
    expect(isUnique(EXERCISE_LIBRARY.map((e) => e.name.ru.toLowerCase()))).toBe(true);
    expect(isUnique(EXERCISE_LIBRARY.map((e) => e.name.en.toLowerCase()))).toBe(true);
    expect(failing((e) => e.name.ru.trim() !== "" && e.name.en.trim() !== "")).toEqual([]);
  });

  it("has every exercise of the built-in programs", () => {
    const keys = new Set(EXERCISE_LIBRARY.map((e) => e.key));
    expect(REQUIRED_KEYS.filter((key) => !keys.has(key))).toEqual([]);
  });

  it("uses known types, places and equipment", () => {
    expect(failing((e) => EXERCISE_TYPES.includes(e.type) && EXERCISE_LOCATIONS.includes(e.location))).toEqual([]);
    expect(failing((e) => e.equipment.length > 0 && isUnique(e.equipment) && e.equipment.every((item) => EQUIPMENT.includes(item)))).toEqual([]);
    expect(failing((e) => !e.equipment.includes("bodyweight") || e.equipment.length === 1)).toEqual([]);
  });

  it("names one or two main muscles and does not repeat them", () => {
    expect(failing((e) => e.primary.length >= 1 && e.primary.length <= 2 && e.secondary.length <= 4)).toEqual([]);
    expect(failing((e) => isUnique([...e.primary, ...e.secondary]))).toEqual([]);
  });

  it.each(MUSCLES)("covers %s", (muscle) => {
    const count = EXERCISE_LIBRARY.filter((e) => e.primary.includes(muscle)).length;
    expect(count).toBeGreaterThanOrEqual(muscle === "forearms" ? 3 : 5);
  });

  it("has MET for cardio only", () => {
    expect(failing((e) => (e.type === "cardio" ? (e.met ?? 0) > 1 : e.met === undefined))).toEqual([]);
  });

  it.each(["ru", "en"] as const)("has clean texts in %s", (language) => {
    expect(failing((e) => e.description[language].trim() !== "" && e.description[language].length <= 260)).toEqual([]);
    expect(failing((e) => !/[–—]|\.\.\./.test(e.name[language] + e.description[language]))).toEqual([]);
  });
});
