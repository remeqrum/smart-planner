import type { Band, Program, TemplateExercise, WorkoutTemplate } from "../lib/workouts";
import { notifyChange } from "./changes";
import { getDb, type DbStatement } from "./db";
import { newId, nowUtc } from "./records";
import { groupBy, putRow, removeOthers, setDeleted } from "./statements";

interface TemplateRow {
  id: string;
  program_id: string | null;
  name: string;
  note: string;
}

interface ExerciseRow {
  id: string;
  template_id: string;
  exercise_id: string;
  sets: number;
  reps: number | null;
  weight: number | null;
  band: Band | null;
  seconds: number | null;
  distance: number | null;
  rest: number | null;
  note: string;
}

interface ProgramRow {
  id: string;
  name: string;
  note: string;
  weeks: number;
  cycle_weeks: number;
}

const exerciseFromRow = (r: ExerciseRow): TemplateExercise => ({
  id: r.id,
  exerciseId: r.exercise_id,
  sets: r.sets,
  reps: r.reps,
  weight: r.weight,
  band: r.band,
  seconds: r.seconds,
  distance: r.distance,
  rest: r.rest,
  note: r.note,
});

async function loadTemplates(where: string, params: unknown[] = []): Promise<WorkoutTemplate[]> {
  const db = await getDb();
  const rows = await db.select<TemplateRow>(`SELECT id, program_id, name, note FROM workout_templates WHERE ${where} ORDER BY sort_order, created_at`, params);
  if (rows.length === 0) return [];
  const exercises = await db.select<ExerciseRow>(
    `SELECT id, template_id, exercise_id, sets, reps, weight, band, seconds, distance, rest, note
     FROM template_exercises WHERE deleted_at IS NULL AND template_id IN (${rows.map((_, i) => `$${i + 1}`).join(", ")}) ORDER BY sort_order`,
    rows.map((r) => r.id),
  );
  const byTemplate = groupBy(exercises, "template_id");
  return rows.map((r) => ({ id: r.id, programId: r.program_id, name: r.name, note: r.note, exercises: (byTemplate.get(r.id) ?? []).map(exerciseFromRow) }));
}

function templateStatements(template: WorkoutTemplate, order: number): DbStatement[] {
  return [
    putRow("workout_templates", { id: template.id, program_id: template.programId, name: template.name.trim(), note: template.note.trim(), sort_order: order }),
    removeOthers("template_exercises", "template_id", template.id, template.exercises.map((e) => e.id)),
    ...template.exercises.map((e, i) =>
      putRow("template_exercises", {
        id: e.id,
        template_id: template.id,
        exercise_id: e.exerciseId,
        sort_order: i,
        sets: e.sets,
        reps: e.reps,
        weight: e.weight,
        band: e.band,
        seconds: e.seconds,
        distance: e.distance,
        rest: e.rest,
        note: e.note.trim(),
      }),
    ),
  ];
}

/** The place of a stored record, or the next one for a new record. */
async function orderOf(table: "programs" | "workout_templates", id: string): Promise<number> {
  const db = await getDb();
  const [row] = await db.select<{ place: number }>(
    `SELECT COALESCE((SELECT sort_order FROM ${table} WHERE id = $1), (SELECT MAX(sort_order) + 1 FROM ${table}), 0) AS place`,
    [id],
  );
  return row.place;
}

/** The same template with ids of its own. */
export function copyTemplate(template: WorkoutTemplate, changes: Partial<Pick<WorkoutTemplate, "name" | "programId">> = {}): WorkoutTemplate {
  return { ...template, id: newId(), programId: null, ...changes, exercises: template.exercises.map((e) => ({ ...e, id: newId() })) };
}

export function copyProgram(program: Program, name: string): Program {
  const id = newId();
  const templates = new Map(program.templates.map((t) => [t.id, copyTemplate(t, { programId: id })]));
  return {
    ...program,
    id,
    name,
    templates: [...templates.values()],
    days: program.days.flatMap((d) => {
      const template = templates.get(d.templateId);
      return template ? [{ ...d, id: newId(), templateId: template.id }] : [];
    }),
  };
}

async function setTemplateDeleted(id: string, deleted: boolean): Promise<void> {
  const db = await getDb();
  await db.transaction([setDeleted("workout_templates", [id], deleted)]);
  notifyChange("programs");
}

export const programsRepository = {
  /** Templates that are not a part of a program. */
  listTemplates(): Promise<WorkoutTemplate[]> {
    return loadTemplates("deleted_at IS NULL AND program_id IS NULL");
  },

  /** Also finds deleted ones: a workout may still be planned from them. */
  async getTemplate(id: string): Promise<WorkoutTemplate | null> {
    return (await loadTemplates("id = $1", [id]))[0] ?? null;
  },

  async saveTemplate(template: WorkoutTemplate): Promise<void> {
    const db = await getDb();
    await db.transaction(templateStatements(template, await orderOf("workout_templates", template.id)));
    notifyChange("programs");
  },

  removeTemplate: (id: string) => setTemplateDeleted(id, true),
  restoreTemplate: (id: string) => setTemplateDeleted(id, false),

  /** Writes a new target weight, reps or time into the plan. */
  async setTargets(exercise: TemplateExercise): Promise<void> {
    const db = await getDb();
    await db.execute("UPDATE template_exercises SET reps = $1, weight = $2, seconds = $3, distance = $4, updated_at = $5 WHERE id = $6", [
      exercise.reps,
      exercise.weight,
      exercise.seconds,
      exercise.distance,
      nowUtc(),
      exercise.id,
    ]);
    notifyChange("programs");
  },

  async listPrograms(): Promise<Program[]> {
    const db = await getDb();
    const programs = await db.select<ProgramRow>("SELECT id, name, note, weeks, cycle_weeks FROM programs WHERE deleted_at IS NULL ORDER BY sort_order, created_at");
    if (programs.length === 0) return [];
    const [templates, days] = await Promise.all([
      loadTemplates("deleted_at IS NULL AND program_id IS NOT NULL"),
      db.select<{ id: string; program_id: string; template_id: string; week: number; weekday: number }>(
        "SELECT id, program_id, template_id, week, weekday FROM program_days WHERE deleted_at IS NULL ORDER BY week, weekday",
      ),
    ]);
    const templatesOf = groupBy(templates, "programId");
    const daysOf = groupBy(days, "program_id");
    return programs.map((p) => ({
      id: p.id,
      name: p.name,
      note: p.note,
      weeks: p.weeks,
      cycleWeeks: p.cycle_weeks,
      templates: templatesOf.get(p.id) ?? [],
      days: (daysOf.get(p.id) ?? []).map((d) => ({ id: d.id, week: d.week, weekday: d.weekday, templateId: d.template_id })),
    }));
  },

  /** Stores a program with its templates and schedule. */
  async saveProgram(program: Program): Promise<void> {
    const db = await getDb();
    const { id, templates, days } = program;
    await db.transaction([
      putRow("programs", { id, name: program.name.trim(), note: program.note.trim(), weeks: program.weeks, cycle_weeks: program.cycleWeeks, sort_order: await orderOf("programs", id) }),
      removeOthers("program_days", "program_id", id, days.map((d) => d.id)),
      removeOthers("workout_templates", "program_id", id, templates.map((t) => t.id)),
      ...templates.flatMap((t, i) => templateStatements({ ...t, programId: id }, i)),
      ...days.map((d) => putRow("program_days", { id: d.id, program_id: id, template_id: d.templateId, week: d.week, weekday: d.weekday })),
    ]);
    notifyChange("programs");
  },

  async setProgramDeleted(id: string, deleted: boolean): Promise<void> {
    const db = await getDb();
    await db.transaction([setDeleted("programs", [id], deleted)]);
    notifyChange("programs");
  },
};
