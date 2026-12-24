import { weekStartOf, type FirstDay } from "./habitStats";
import type { DateSpan } from "./plannerStats";
import { addDays, daysBetween } from "./time";
import { MUSCLES, workoutStatus, type ExerciseType, type Muscle, type PlannedWorkout, type WorkoutSession, type WorkoutSet } from "./workouts";

/** Numbers about logged workouts. Only sets that are checked off count. */

/** What the statistics need to know about an exercise. */
export interface ExerciseFacts {
  type: ExerciseType;
  primary: Muscle[];
  secondary: Muscle[];
  met: number | null;
  /** Stretching does not train a muscle. */
  stretch: boolean;
}

const trains = (exercise: ExerciseFacts | undefined): exercise is ExerciseFacts => exercise !== undefined && exercise.type !== "cardio" && !exercise.stretch;

const doneSets = (sets: WorkoutSet[]) => sets.filter((s) => s.done);
const sum = (values: (number | null)[]) => values.reduce<number>((total, v) => total + (v ?? 0), 0);
const highest = (values: (number | null)[]): number | null => {
  const best = Math.max(0, ...values.map((v) => v ?? 0));
  return best > 0 ? best : null;
};

/** Epley formula. One repetition is the maximum itself. */
export function oneRepMax(weight: number, reps: number): number {
  return reps <= 1 ? weight : weight * (1 + reps / 30);
}

export const METRICS = {
  weight: ["maxWeight", "oneRepMax", "volume", "reps"],
  bodyweight: ["reps", "totalReps", "maxWeight"],
  time: ["longest", "time"],
  cardio: ["distance", "time", "pace", "speed"],
} as const satisfies Record<ExerciseType, readonly string[]>;
export type Metric = (typeof METRICS)[ExerciseType][number];

/** Value of a metric in one workout, null when there is nothing to show. Pace in seconds per meter, speed in meters per second. */
export function metricOf(metric: Metric, sets: WorkoutSet[]): number | null {
  const done = doneSets(sets);
  switch (metric) {
    case "maxWeight":
      return highest(done.map((s) => s.weight));
    case "oneRepMax":
      return highest(done.map((s) => (s.weight && s.reps ? oneRepMax(s.weight, s.reps) : null)));
    case "volume":
      return sum(done.map((s) => (s.weight ?? 0) * (s.reps ?? 0))) || null;
    case "reps":
      return highest(done.map((s) => s.reps));
    case "totalReps":
      return sum(done.map((s) => s.reps)) || null;
    case "longest":
      return highest(done.map((s) => s.seconds));
    case "time":
      return sum(done.map((s) => s.seconds)) || null;
    case "distance":
      return sum(done.map((s) => s.distance)) || null;
    case "pace":
    case "speed": {
      // Only sets with both values say how fast it was.
      const full = done.filter((s) => s.seconds && s.distance);
      const seconds = sum(full.map((s) => s.seconds));
      const distance = sum(full.map((s) => s.distance));
      if (full.length === 0) return null;
      return metric === "pace" ? seconds / distance : distance / seconds;
    }
  }
}

export interface MetricPoint {
  sessionId: string;
  date: string;
  value: number;
}

/** A metric of an exercise over time, the oldest workout first. */
export function exerciseProgress(sessions: WorkoutSession[], exerciseId: string, metric: Metric): MetricPoint[] {
  return sessions
    .flatMap((session) => {
      const sets = session.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets);
      const value = metricOf(metric, sets);
      return value === null ? [] : [{ sessionId: session.id, date: session.date, value }];
    })
    .reverse();
}

const inside = (date: string, span: DateSpan) => date >= span.start && date <= span.end;

/** Weight lifted: weight x reps of all done sets of a workout. */
export function sessionVolume(session: WorkoutSession, exercises: Map<string, ExerciseFacts>): number {
  // The weight added to an own weight exercise says little about the work, so it does not count.
  return sum(session.exercises.filter((e) => exercises.get(e.exerciseId)?.type === "weight").map((e) => metricOf("volume", e.sets)));
}

/** Working sets per muscle: a set counts as 1 for a primary muscle and as 0.5 for a secondary one. Cardio and stretching do not count. */
export function muscleSets(sessions: WorkoutSession[], exercises: Map<string, ExerciseFacts>, span: DateSpan): Record<Muscle, number> {
  const totals = Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Record<Muscle, number>;
  for (const session of sessions) {
    if (!inside(session.date, span)) continue;
    for (const { exerciseId, sets } of session.exercises) {
      const exercise = exercises.get(exerciseId);
      if (!trains(exercise)) continue;
      const count = doneSets(sets).length;
      for (const m of exercise.primary) totals[m] += count;
      for (const m of exercise.secondary) totals[m] += count / 2;
    }
  }
  return totals;
}

/** Days since each muscle was last trained, also as a secondary one, null when it never was. */
export function daysSinceTrained(sessions: WorkoutSession[], exercises: Map<string, ExerciseFacts>, today: string): Record<Muscle, number | null> {
  const days = Object.fromEntries(MUSCLES.map((m) => [m, null])) as Record<Muscle, number | null>;
  for (const session of sessions) {
    if (session.date > today) continue;
    const ago = daysBetween(session.date, today);
    for (const { exerciseId, sets } of session.exercises) {
      const exercise = exercises.get(exerciseId);
      if (!trains(exercise) || doneSets(sets).length === 0) continue;
      for (const m of [...exercise.primary, ...exercise.secondary]) days[m] = Math.min(days[m] ?? ago, ago);
    }
  }
  return days;
}

export interface WeekStats extends DateSpan {
  workouts: number;
  /** Planned workouts that were logged or missed; the ones still ahead do not count. */
  planned: number;
  done: number;
  volume: number;
  minutes: number;
}

/** The last `count` weeks, the current one is the last. */
export function weeklyStats(sessions: WorkoutSession[], planned: PlannedWorkout[], exercises: Map<string, ExerciseFacts>, today: string, count: number, firstDay: FirstDay): WeekStats[] {
  const first = addDays(weekStartOf(today, firstDay), -7 * (count - 1));
  const weeks = Array.from({ length: count }, (_, i): WeekStats => {
    const start = addDays(first, i * 7);
    return { start, end: addDays(start, 6), workouts: 0, planned: 0, done: 0, volume: 0, minutes: 0 };
  });
  const weekOf = (date: string) => weeks[Math.floor(daysBetween(first, date) / 7)] as WeekStats | undefined;
  for (const session of sessions) {
    const week = weekOf(session.date);
    if (!week) continue;
    week.workouts++;
    week.volume += sessionVolume(session, exercises);
    week.minutes += session.minutes ?? 0;
  }
  for (const workout of planned) {
    const week = weekOf(workout.date);
    const status = workoutStatus(workout, today);
    if (!week || status === "planned") continue;
    week.planned++;
    if (status === "done") week.done++;
  }
  return weeks;
}

/** Share of the planned workouts of a period that were done, null when nothing was planned. */
export function adherence(planned: PlannedWorkout[], span: DateSpan, today: string): number | null {
  const due = planned.filter((w) => inside(w.date, span) && workoutStatus(w, today) !== "planned");
  return due.length === 0 ? null : due.filter((w) => w.sessionId).length / due.length;
}

/** Strength training with rests between the sets, between "moderate" and "vigorous" in the Compendium of Physical Activities. */
const STRENGTH_MET = 5;
/** Cardio the user added without a known MET. */
const CARDIO_MET = 7;

/** Burned calories: MET x body weight x hours. Cardio counts with its own MET for its own time, the rest of the workout as strength training. */
export function estimateCalories(session: Pick<WorkoutSession, "minutes" | "exercises">, exercises: Map<string, ExerciseFacts>, bodyWeight: number): number | null {
  let cardioHours = 0;
  let burned = 0;
  for (const { exerciseId, sets } of session.exercises) {
    const exercise = exercises.get(exerciseId);
    if (exercise?.type !== "cardio") continue;
    const hours = sum(doneSets(sets).map((s) => s.seconds)) / 3600;
    cardioHours += hours;
    burned += hours * (exercise.met ?? CARDIO_MET);
  }
  const onlyCardio = session.exercises.length > 0 && session.exercises.every((e) => exercises.get(e.exerciseId)?.type === "cardio");
  // Rests between intervals are not strength training.
  if (!onlyCardio || cardioHours === 0) burned += Math.max(0, (session.minutes ?? 0) / 60 - cardioHours) * (onlyCardio ? CARDIO_MET : STRENGTH_MET);
  const calories = Math.round(burned * bodyWeight);
  return calories > 0 ? calories : null;
}
