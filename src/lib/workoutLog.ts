import { NO_TARGETS, type ExerciseType, type SessionExercise, type SetValues, type TemplateExercise, type WorkoutSession, type WorkoutSet } from "./workouts";

/** Filling in the log of a workout: values from the plan and from the last time, and what to try next. */

/** How much more to do once the plan was completed. */
export interface ProgressionSteps {
  /** Kilograms. */
  weight: number;
  reps: number;
  percent: number;
}

/** The last workout with done sets of the exercise. `sessions` are sorted, the newest first. */
export function lastResult(
  sessions: WorkoutSession[],
  exerciseId: string,
  before: { date: string; sessionId?: string },
): { date: string; exercise: SessionExercise } | null {
  const own = sessions.findIndex((s) => s.id === before.sessionId);
  for (const [i, session] of sessions.entries()) {
    if (session.date > before.date || session.id === before.sessionId) continue;
    // Of two workouts on one day the one logged first is the earlier one.
    if (session.date === before.date && own !== -1 && i < own) continue;
    const exercise = session.exercises.find((e) => e.exerciseId === exerciseId && e.sets.some((s) => s.done));
    if (exercise) return { date: session.date, exercise };
  }
  return null;
}

const atLeast = (value: number | null, target: number | null) => target === null || (value ?? 0) >= target;

function completedPlan(set: WorkoutSet, type: ExerciseType): boolean {
  if (!set.done) return false;
  const { planned } = set;
  if (type === "weight" || type === "bodyweight") return atLeast(set.reps, planned.reps) && atLeast(set.weight, planned.weight);
  return atLeast(set.seconds, planned.seconds) && atLeast(set.distance, planned.distance);
}

function hasTarget({ planned }: WorkoutSet, type: ExerciseType): boolean {
  if (type === "weight" || type === "bodyweight") return planned.reps !== null;
  return planned.seconds !== null || planned.distance !== null;
}

const lowest = (values: (number | null)[]): number | null => {
  const known = values.filter((v): v is number => v !== null);
  return known.length > 0 ? Math.min(...known) : null;
};

/** Adds a percentage and rounds to a whole number of steps, at least one step more. */
function grow(value: number, percent: number, step: number): number {
  const base = Math.round(value / step) * step;
  return Math.max(Math.round((value * (1 + percent / 100)) / step) * step, base > value ? base : base + step);
}

export type Suggestion = Partial<Pick<SetValues, "reps" | "weight" | "seconds" | "distance">>;

/** What to do next time after every planned set was completed; null when it was not, or there was no plan. */
export function suggestNext(type: ExerciseType, last: SessionExercise, steps: ProgressionSteps): Suggestion | null {
  const planned = last.sets.filter((s) => hasTarget(s, type));
  if (planned.length === 0 || !planned.every((s) => completedPlan(s, type))) return null;
  if (type === "weight") {
    const weight = lowest(planned.map((s) => s.weight));
    return weight === null || weight === 0 ? null : { weight: weight + steps.weight };
  }
  if (type === "bodyweight") {
    const reps = lowest(planned.map((s) => s.reps));
    return reps === null ? null : { reps: reps + steps.reps };
  }
  const distance = type === "cardio" ? lowest(planned.map((s) => (s.planned.distance === null ? null : s.distance))) : null;
  if (distance) return { distance: grow(distance, steps.percent, 100) };
  const seconds = lowest(planned.map((s) => s.seconds));
  return seconds ? { seconds: grow(seconds, steps.percent, seconds >= 600 ? 60 : 5) } : null;
}

/** The suggestion asks for more than the plan already does. */
export function exceedsPlan(suggestion: Suggestion, plan: SetValues): boolean {
  return (["reps", "weight", "seconds", "distance"] as const).some((key) => (suggestion[key] ?? 0) > (plan[key] ?? 0));
}

/** Weight and band that the plan leaves open are taken from the last time. */
export function planWithLast(plan: SetValues, last: SessionExercise | null, index = 0): SetValues {
  const done = last?.sets.filter((s) => s.done) ?? [];
  const like = done[Math.min(index, done.length - 1)];
  return { reps: plan.reps, weight: plan.weight ?? like?.weight ?? null, band: plan.band ?? like?.band ?? null, seconds: plan.seconds, distance: plan.distance };
}

/** The sets of a planned exercise, ready to be corrected and checked off. */
export function setsFromPlan(plan: TemplateExercise, last: SessionExercise | null, newId: () => string): WorkoutSet[] {
  return Array.from({ length: plan.sets }, (_, i) => ({
    ...planWithLast(plan, last, i),
    id: newId(),
    done: false,
    planned: { reps: plan.reps, weight: plan.weight, seconds: plan.seconds, distance: plan.distance },
  }));
}

/** One more set with the values of the previous one. */
export function repeatSet(sets: WorkoutSet[], id: string): WorkoutSet {
  const previous = sets.at(-1);
  if (!previous) return { reps: null, weight: null, band: null, seconds: null, distance: null, id, done: false, planned: NO_TARGETS };
  return { ...previous, id, planned: NO_TARGETS };
}

const SECONDS_PER_REP = 4;
const SECONDS_PER_METER = 0.4;
const DEFAULT_REST = 60;

/** How long a workout takes by its plan, rounded up to 5 minutes. */
export function estimateMinutes(exercises: TemplateExercise[]): number {
  const seconds = exercises.reduce((total, e) => {
    const work = e.seconds ?? (e.reps !== null ? e.reps * SECONDS_PER_REP : e.distance !== null ? e.distance * SECONDS_PER_METER : 40);
    // A single set of cardio needs no rest.
    const rest = e.rest ?? (e.sets > 1 || e.reps !== null ? DEFAULT_REST : 0);
    return total + e.sets * (work + rest);
  }, 0);
  return Math.max(15, Math.ceil(seconds / 300) * 5);
}
