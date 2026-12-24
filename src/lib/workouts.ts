/** Words and rules of workouts shared by the library, the repositories and the screens. */

export const EXERCISE_TYPES = ["weight", "bodyweight", "time", "cardio"] as const;
/**
 * How an exercise is logged: weight x reps, own weight x reps (with extra weight or a band if needed),
 * time, or time and distance.
 */
export type ExerciseType = (typeof EXERCISE_TYPES)[number];

export const MUSCLES = ["chest", "back", "shoulders", "biceps", "triceps", "forearms", "core", "lowerBack", "glutes", "quads", "hamstrings", "calves"] as const;
export type Muscle = (typeof MUSCLES)[number];

export const EQUIPMENT = ["bodyweight", "barbell", "dumbbells", "kettlebell", "machine", "cable", "bench", "pullupBar", "bands", "mat", "cardio"] as const;
/** "cardio" is a treadmill, a bike and the like. "bodyweight" means nothing is needed. */
export type Equipment = (typeof EQUIPMENT)[number];

/** Where an exercise can be done. */
export const EXERCISE_LOCATIONS = ["gym", "home", "both"] as const;
export type ExerciseLocation = (typeof EXERCISE_LOCATIONS)[number];

/** Where a workout takes place. */
export const WORKOUT_LOCATIONS = ["gym", "home"] as const;
export type WorkoutLocation = (typeof WORKOUT_LOCATIONS)[number];

export const BANDS = ["light", "medium", "heavy", "extraHeavy"] as const;
export type Band = (typeof BANDS)[number];

/** Weight in kg, time in seconds, distance in meters. For "bodyweight" the weight is what was added. */
export interface SetValues {
  reps: number | null;
  weight: number | null;
  band: Band | null;
  seconds: number | null;
  distance: number | null;
}

export interface TemplateExercise extends SetValues {
  id: string;
  exerciseId: string;
  sets: number;
  /** Seconds between sets. */
  rest: number | null;
  note: string;
}

export interface WorkoutTemplate {
  id: string;
  /** Null for a template that is not a part of a program. */
  programId: string | null;
  name: string;
  note: string;
  exercises: TemplateExercise[];
}

export interface ProgramDay {
  id: string;
  /** Week of the cycle, from 1. */
  week: number;
  /** ISO weekday, 1 = Monday. */
  weekday: number;
  templateId: string;
}

export interface Program {
  id: string;
  name: string;
  note: string;
  weeks: number;
  /** The schedule repeats after this many weeks. */
  cycleWeeks: number;
  templates: WorkoutTemplate[];
  days: ProgramDay[];
}

export interface PlannedWorkout {
  id: string;
  /** The calendar event that holds the title, the time and the reminders. */
  eventId: string;
  title: string;
  allDay: boolean;
  /** UTC instants, or dates when allDay. */
  start: string;
  end: string;
  timeZone: string;
  reminders: number[];
  /** Local date of the start. */
  date: string;
  templateId: string | null;
  programId: string | null;
  /** Shared by the workouts that were planned together, null for a single one. */
  seriesId: string | null;
  location: WorkoutLocation;
  /** What was logged for it. */
  sessionId: string | null;
}

export type PlanTargets = Omit<SetValues, "band">;

export interface WorkoutSet extends SetValues {
  id: string;
  done: boolean;
  planned: PlanTargets;
}

export interface SessionExercise {
  id: string;
  exerciseId: string;
  note: string;
  sets: WorkoutSet[];
}

export interface WorkoutSession {
  id: string;
  plannedId: string | null;
  title: string;
  /** Local date. */
  date: string;
  location: WorkoutLocation;
  minutes: number | null;
  note: string;
  calories: number | null;
  /** Entered by the user or estimated by the app. */
  caloriesSource: "manual" | "estimated" | null;
  exercises: SessionExercise[];
}

export const NO_VALUES: SetValues = { reps: null, weight: null, band: null, seconds: null, distance: null };
export const NO_TARGETS: PlanTargets = { reps: null, weight: null, seconds: null, distance: null };

export type WorkoutStatus = "done" | "missed" | "planned";

/** A workout of today can still be done, an earlier one without results was missed. */
export function workoutStatus(workout: Pick<PlannedWorkout, "date" | "sessionId">, today: string): WorkoutStatus {
  if (workout.sessionId) return "done";
  return workout.date < today ? "missed" : "planned";
}
