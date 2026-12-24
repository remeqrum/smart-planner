import { addMinutesToInstant, fromInstant, toInstant } from "../lib/time";
import type { Band, PlannedWorkout, SessionExercise, WorkoutLocation, WorkoutSession, WorkoutSet } from "../lib/workouts";
import { notifyChange } from "./changes";
import { getDb, type DbStatement } from "./db";
import type { EventInput } from "./eventSeries";
import { insertEventStatement } from "./eventsRepository";
import { newId, nowUtc } from "./records";
import { groupBy, putRow, removeOthers, setDeleted } from "./statements";

/** Time of a workout. Without a time of day it takes the whole day. */
export interface WorkoutTime {
  date: string;
  /** HH:MM or "". */
  time: string;
  minutes: number;
}

export interface PlanInput extends WorkoutTime {
  title: string;
  templateId: string | null;
  programId: string | null;
  location: WorkoutLocation;
  reminders: number[];
}

interface PlannedRow {
  id: string;
  event_id: string;
  template_id: string | null;
  program_id: string | null;
  series_id: string | null;
  location: WorkoutLocation;
  title: string;
  all_day: number;
  start_at: string | null;
  end_at: string | null;
  start_date: string | null;
  end_date: string | null;
  time_zone: string;
  reminders: string;
  session_id: string | null;
}

// A workout is there as long as its event is: deleting and restoring the event is enough.
const SELECT_PLANNED = `
  SELECT p.id, p.event_id, p.template_id, p.program_id, p.series_id, p.location, e.title, e.all_day, e.start_at, e.end_at, e.start_date, e.end_date, e.time_zone, e.reminders,
    (SELECT s.id FROM workout_sessions s WHERE s.planned_id = p.id AND s.deleted_at IS NULL ORDER BY s.created_at LIMIT 1) AS session_id
  FROM planned_workouts p JOIN events e ON e.id = p.event_id AND e.deleted_at IS NULL
  WHERE p.deleted_at IS NULL`;

function plannedFromRow(r: PlannedRow): PlannedWorkout {
  const allDay = r.all_day === 1;
  const start = (allDay ? r.start_date : r.start_at) ?? "";
  return {
    id: r.id,
    eventId: r.event_id,
    title: r.title,
    allDay,
    start,
    end: (allDay ? r.end_date : r.end_at) ?? "",
    timeZone: r.time_zone,
    reminders: JSON.parse(r.reminders) as number[],
    date: allDay ? start : fromInstant(start).date,
    templateId: r.template_id,
    programId: r.program_id,
    seriesId: r.series_id,
    location: r.location,
    sessionId: r.session_id,
  };
}

function eventTime({ date, time, minutes }: WorkoutTime, timeZone: string): Pick<EventInput, "allDay" | "start" | "end"> {
  if (time === "") return { allDay: true, start: date, end: date };
  const start = toInstant(date, time, timeZone);
  return { allDay: false, start, end: addMinutesToInstant(start, minutes) };
}

interface SessionRow {
  id: string;
  planned_id: string | null;
  title: string;
  date: string;
  location: WorkoutLocation;
  minutes: number | null;
  note: string;
  calories_burned: number | null;
  calories_source: "manual" | "estimated" | null;
}

interface SetRow {
  id: string;
  session_exercise_id: string;
  done: number;
  reps: number | null;
  weight: number | null;
  band: Band | null;
  seconds: number | null;
  distance: number | null;
  planned_reps: number | null;
  planned_weight: number | null;
  planned_seconds: number | null;
  planned_distance: number | null;
}

const setFromRow = (r: SetRow): WorkoutSet => ({
  id: r.id,
  done: r.done === 1,
  reps: r.reps,
  weight: r.weight,
  band: r.band,
  seconds: r.seconds,
  distance: r.distance,
  planned: { reps: r.planned_reps, weight: r.planned_weight, seconds: r.planned_seconds, distance: r.planned_distance },
});

/** Removes and restores events in one step. */
async function switchEvents(removed: string[], restored: string[] = []): Promise<void> {
  if (removed.length + restored.length === 0) return;
  const db = await getDb();
  await db.transaction([...(removed.length > 0 ? [setDeleted("events", removed, true)] : []), ...(restored.length > 0 ? [setDeleted("events", restored, false)] : [])]);
  notifyChange("events", "workouts");
}

async function setSessionDeleted(id: string, deleted: boolean): Promise<void> {
  const db = await getDb();
  await db.transaction([setDeleted("workout_sessions", [id], deleted)]);
  notifyChange("workouts");
}

export const workoutsRepository = {
  /** All planned workouts, by date and time. */
  async listPlanned(): Promise<PlannedWorkout[]> {
    const db = await getDb();
    const rows = (await db.select<PlannedRow>(SELECT_PLANNED)).map(plannedFromRow);
    return rows.sort((a, b) => a.date.localeCompare(b.date) || Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start));
  },

  /** Puts workouts into the calendar, in place of `replaced` ones. Returns how to undo it. */
  async plan(inputs: PlanInput[], timeZone: string, replaced: Pick<PlannedWorkout, "eventId">[] = []): Promise<() => Promise<void>> {
    const db = await getDb();
    const oldIds = replaced.map((w) => w.eventId);
    const added = inputs.map((input) => ({ input, eventId: newId() }));
    const seriesId = inputs.length > 1 ? newId() : null;
    await db.transaction([
      ...(oldIds.length > 0 ? [setDeleted("events", oldIds, true)] : []),
      ...added.flatMap(({ input, eventId }) => {
        const event: EventInput = { title: input.title, description: "", location: "", categoryId: null, ...eventTime(input, timeZone), timeZone, rrule: null, reminders: input.reminders };
        return [
          insertEventStatement(eventId, event),
          putRow("planned_workouts", { id: newId(), event_id: eventId, template_id: input.templateId, program_id: input.programId, series_id: seriesId, location: input.location }),
        ];
      }),
    ]);
    notifyChange("events", "workouts");
    return () => switchEvents(added.map((x) => x.eventId), oldIds);
  },

  /** Saves new details of workouts, each with its own date. */
  async updatePlanned(changes: { workout: Pick<PlannedWorkout, "id" | "eventId">; input: PlanInput }[], timeZone: string): Promise<void> {
    const db = await getDb();
    const now = nowUtc();
    await db.transaction(
      changes.flatMap(({ workout, input }): DbStatement[] => {
        const { allDay, start, end } = eventTime(input, timeZone);
        return [
          {
            sql: `UPDATE events SET title = $1, all_day = $2, start_at = $3, end_at = $4, start_date = $5, end_date = $6, time_zone = $7, reminders = $8, updated_at = $9 WHERE id = $10`,
            params: [input.title.trim(), allDay ? 1 : 0, allDay ? null : start, allDay ? null : end, allDay ? start : null, allDay ? end : null, timeZone, JSON.stringify(input.reminders), now, workout.eventId],
          },
          {
            sql: "UPDATE planned_workouts SET template_id = $1, program_id = $2, location = $3, updated_at = $4 WHERE id = $5",
            params: [input.templateId, input.programId, input.location, now, workout.id],
          },
        ];
      }),
    );
    notifyChange("events", "workouts");
  },

  /** Takes workouts out of the calendar. Returns how to undo it. */
  async removePlanned(workouts: Pick<PlannedWorkout, "eventId">[]): Promise<() => Promise<void>> {
    const ids = workouts.map((w) => w.eventId);
    await switchEvents(ids);
    return () => switchEvents([], ids);
  },

  /** All logged workouts, the newest first. */
  async listSessions(): Promise<WorkoutSession[]> {
    const db = await getDb();
    const [sessions, exercises, sets] = await Promise.all([
      db.select<SessionRow>(
        "SELECT id, planned_id, title, date, location, minutes, note, calories_burned, calories_source FROM workout_sessions WHERE deleted_at IS NULL ORDER BY date DESC, created_at DESC",
      ),
      db.select<{ id: string; session_id: string; exercise_id: string; note: string }>("SELECT id, session_id, exercise_id, note FROM session_exercises WHERE deleted_at IS NULL ORDER BY sort_order"),
      db.select<SetRow>(
        `SELECT id, session_exercise_id, done, reps, weight, band, seconds, distance, planned_reps, planned_weight, planned_seconds, planned_distance
         FROM set_entries WHERE deleted_at IS NULL ORDER BY sort_order`,
      ),
    ]);
    const exercisesOf = groupBy(exercises, "session_id");
    const setsOf = groupBy(sets, "session_exercise_id");
    return sessions.map((s) => ({
      id: s.id,
      plannedId: s.planned_id,
      title: s.title,
      date: s.date,
      location: s.location,
      minutes: s.minutes,
      note: s.note,
      calories: s.calories_burned,
      caloriesSource: s.calories_source,
      exercises: (exercisesOf.get(s.id) ?? []).map((e): SessionExercise => ({ id: e.id, exerciseId: e.exercise_id, note: e.note, sets: (setsOf.get(e.id) ?? []).map(setFromRow) })),
    }));
  },

  async saveSession(session: WorkoutSession): Promise<void> {
    const db = await getDb();
    await db.transaction([
      putRow("workout_sessions", {
        id: session.id,
        planned_id: session.plannedId,
        title: session.title.trim(),
        date: session.date,
        location: session.location,
        minutes: session.minutes,
        note: session.note.trim(),
        calories_burned: session.calories,
        calories_source: session.calories === null ? null : session.caloriesSource,
      }),
      removeOthers("session_exercises", "session_id", session.id, session.exercises.map((e) => e.id)),
      ...session.exercises.flatMap((e, i) => [
        putRow("session_exercises", { id: e.id, session_id: session.id, exercise_id: e.exerciseId, sort_order: i, note: e.note.trim() }),
        removeOthers("set_entries", "session_exercise_id", e.id, e.sets.map((s) => s.id)),
        ...e.sets.map((s, k) =>
          putRow("set_entries", {
            id: s.id,
            session_exercise_id: e.id,
            sort_order: k,
            done: s.done ? 1 : 0,
            reps: s.reps,
            weight: s.weight,
            band: s.band,
            seconds: s.seconds,
            distance: s.distance,
            planned_reps: s.planned.reps,
            planned_weight: s.planned.weight,
            planned_seconds: s.planned.seconds,
            planned_distance: s.planned.distance,
          }),
        ),
      ]),
    ]);
    notifyChange("workouts");
  },

  removeSession: (id: string) => setSessionDeleted(id, true),
  restoreSession: (id: string) => setSessionDeleted(id, false),
};
