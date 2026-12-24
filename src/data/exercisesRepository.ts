import { EQUIPMENT, MUSCLES, type Equipment, type ExerciseLocation, type ExerciseType, type Muscle } from "../lib/workouts";
import { notifyChange } from "./changes";
import { getDb } from "./db";
import { EXERCISE_LIBRARY, libraryId, type LibraryExercise } from "./exerciseLibrary";
import { newId } from "./records";
import { putRow, setDeleted } from "./statements";

export interface ExerciseInput {
  name: string;
  type: ExerciseType;
  primary: Muscle[];
  secondary: Muscle[];
  equipment: Equipment[];
  location: ExerciseLocation;
  description: string;
}

export interface Exercise extends ExerciseInput {
  id: string;
  builtin: boolean;
  /** A built-in exercise the user has changed. */
  changed: boolean;
  hidden: boolean;
  /** Custom ones are kept for the workouts they were used in. */
  deleted: boolean;
  /** Other names to search by: a built-in exercise is found in both languages. */
  aliases: string;
  met: number | null;
  stretch: boolean;
}

interface Row {
  id: string;
  name: string;
  type: ExerciseType;
  primary_muscles: string;
  secondary_muscles: string;
  equipment: string;
  location: ExerciseLocation;
  description: string;
  hidden: number;
  deleted_at: string | null;
}

const LIBRARY_BY_ID = new Map(EXERCISE_LIBRARY.map((e) => [libraryId(e.number), e]));
const COLUMNS = "id, name, type, primary_muscles, secondary_muscles, equipment, location, description, hidden, deleted_at";

function parseList<T extends string>(json: string, allowed: readonly T[]): T[] {
  try {
    const value: unknown = JSON.parse(json);
    return Array.isArray(value) ? allowed.filter((a) => value.includes(a)) : [];
  } catch {
    return [];
  }
}

const inputFromRow = (row: Row): ExerciseInput => ({
  name: row.name,
  type: row.type,
  primary: parseList(row.primary_muscles, MUSCLES),
  secondary: parseList(row.secondary_muscles, MUSCLES),
  equipment: parseList(row.equipment, EQUIPMENT),
  location: row.location,
  description: row.description,
});

function fromLibrary(e: LibraryExercise, language: "ru" | "en", row: Row | undefined): Exercise {
  const own = row && row.deleted_at === null ? row : undefined;
  const changed = own !== undefined && own.name !== "";
  const input = changed
    ? inputFromRow(own)
    : { name: e.name[language], type: e.type, primary: e.primary, secondary: e.secondary, equipment: e.equipment, location: e.location, description: e.description[language] };
  return { ...input, id: libraryId(e.number), builtin: true, changed, hidden: own?.hidden === 1, deleted: false, aliases: `${e.name.ru} ${e.name.en}`, met: e.met ?? null, stretch: e.stretch ?? false };
}

const rowOf = (id: string, input: ExerciseInput, hidden: boolean) => ({
  id,
  name: input.name.trim(),
  type: input.type,
  primary_muscles: JSON.stringify(input.primary),
  secondary_muscles: JSON.stringify(input.secondary),
  equipment: JSON.stringify(input.equipment),
  location: input.location,
  description: input.description.trim(),
  hidden: hidden ? 1 : 0,
});

async function put(row: Parameters<typeof putRow>[1]): Promise<void> {
  const db = await getDb();
  const { sql, params } = putRow("exercises", row);
  await db.execute(sql, params);
  notifyChange("exercises");
}

export const exercisesRepository = {
  /** Built-in and custom exercises by name, also the hidden and deleted ones: old workouts need them. */
  async list(language: "ru" | "en"): Promise<Exercise[]> {
    const db = await getDb();
    const rows = await db.select<Row>(`SELECT ${COLUMNS} FROM exercises`);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const builtin = EXERCISE_LIBRARY.map((e) => fromLibrary(e, language, byId.get(libraryId(e.number))));
    const custom = rows
      .filter((r) => !LIBRARY_BY_ID.has(r.id))
      .map((r): Exercise => ({ ...inputFromRow(r), id: r.id, builtin: false, changed: false, hidden: false, deleted: r.deleted_at !== null, aliases: "", met: null, stretch: false }));
    return [...builtin, ...custom].sort((a, b) => a.name.localeCompare(b.name, language));
  },

  async create(input: ExerciseInput): Promise<string> {
    const id = newId();
    await put(rowOf(id, input, false));
    return id;
  },

  async update(exercise: Pick<Exercise, "id" | "hidden">, input: ExerciseInput): Promise<void> {
    await put(rowOf(exercise.id, input, exercise.hidden));
  },

  /** Takes a built-in exercise out of the lists, or back. */
  async setHidden(exercise: Exercise, hidden: boolean): Promise<void> {
    // Without changes only the mark is stored, so the texts of the library stay in the language of the app.
    await put(exercise.changed ? rowOf(exercise.id, exercise, hidden) : { id: exercise.id, name: "", hidden: hidden ? 1 : 0 });
  },

  /** Brings the original texts of a built-in exercise back. */
  async reset(exercise: Exercise): Promise<void> {
    await put({ id: exercise.id, name: "", hidden: exercise.hidden ? 1 : 0 });
  },

  async remove(id: string): Promise<void> {
    await run(id, true);
  },

  async restore(id: string): Promise<void> {
    await run(id, false);
  },

  /** The way an exercise is logged cannot change once there are plans or results. */
  async isUsed(id: string): Promise<boolean> {
    const db = await getDb();
    const [{ used }] = await db.select<{ used: number }>(
      `SELECT EXISTS (SELECT 1 FROM session_exercises WHERE exercise_id = $1 AND deleted_at IS NULL)
           OR EXISTS (SELECT 1 FROM template_exercises WHERE exercise_id = $2 AND deleted_at IS NULL) AS used`,
      [id, id],
    );
    return used === 1;
  },
};

async function run(id: string, deleted: boolean): Promise<void> {
  const db = await getDb();
  const { sql, params } = setDeleted("exercises", [id], deleted);
  await db.execute(sql, params);
  notifyChange("exercises");
}
