import { readdirSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { createSqliteClient, type SqliteClient } from "../../dev/sqliteClient";
import { NO_NUTRIENTS } from "../lib/nutrition";
import { setsFromPlan } from "../lib/workoutLog";
import { attachmentsRepository } from "./attachmentsRepository";
import { BackupError, createBackup, parseBackup, restoreBackup, SCHEMA_VERSION, TABLES, type Backup } from "./backup";
import { bodyRepository } from "./bodyRepository";
import { projectsRepository, tagsRepository } from "./colorListRepository";
import { setDbClient } from "./db";
import { eventsRepository } from "./eventsRepository";
import { exercisesRepository } from "./exercisesRepository";
import { foodLogRepository } from "./foodLogRepository";
import { foodsRepository } from "./foodsRepository";
import { habitsRepository } from "./habitsRepository";
import { PROGRAM_LIBRARY, programFromPreset } from "./programLibrary";
import { programsRepository } from "./programsRepository";
import { newId } from "./records";
import { recipesRepository } from "./recipesRepository";
import { targetsRepository } from "./targetsRepository";
import { taskStatusesRepository } from "./taskStatusesRepository";
import { tasksRepository, type TaskInput } from "./tasksRepository";
import { timeBlocksRepository } from "./timeBlocksRepository";
import { workoutsRepository } from "./workoutsRepository";

let db: SqliteClient;
beforeEach(() => {
  db = createSqliteClient();
  setDbClient(db);
});

const TZ = "Europe/Bratislava";
const task: TaskInput = { title: "Task", description: "<p>Text</p>", projectId: null, priority: 2, dueDate: "2026-07-08", dueAt: null, timeZone: TZ, rrule: null };

async function fill() {
  const project = await projectsRepository.create({ name: "Home", color: "#22c55e" });
  const tag = await tagsRepository.create({ name: "calls", color: "#ef4444" });
  const first = await tasksRepository.create({ ...task, projectId: project.id, rrule: "FREQ=DAILY" }, [tag.id]);
  await tasksRepository.addChecklistItem(first.id, "Step");
  // Creates the next task, which refers to the first one.
  await tasksRepository.setCompleted(first.id, true);
  const removed = await tasksRepository.create({ ...task, title: "Removed" }, []);
  await tasksRepository.remove(removed.id);
  await timeBlocksRepository.create({ taskId: first.id, start: "2026-07-08T08:00:00Z", end: "2026-07-08T09:00:00Z", timeZone: TZ });
  const file = await attachmentsRepository.add(first.id, new File(["hello"], "a.txt"), async (_, f) => f.name);
  const event = await eventsRepository.create({ title: "Call", description: "", location: "", categoryId: null, allDay: true, start: "2026-07-06", end: "2026-07-06", timeZone: TZ, rrule: "FREQ=WEEKLY;BYDAY=MO", reminders: [0] });
  await eventsRepository.removeOccurrence(event.id, "2026-07-13", "this");
  const habit = await habitsRepository.create({ name: "Read", color: "#22c55e", schedule: { kind: "daily" }, startDate: "2026-07-01" });
  await habitsRepository.setDone(habit.id, "2026-07-02", true);
  const program = programFromPreset(PROGRAM_LIBRARY[0], "en");
  await programsRepository.saveProgram(program);
  await exercisesRepository.create({ name: "Own", type: "time", primary: ["core"], secondary: [], equipment: [], location: "both", description: "" });
  await workoutsRepository.plan([{ title: "A", date: "2026-07-06", time: "18:00", minutes: 60, templateId: program.templates[0].id, programId: program.id, location: "gym", reminders: [] }], TZ);
  const [planned] = await workoutsRepository.listPlanned();
  const sets = setsFromPlan(program.templates[0].exercises[0], null, newId);
  await workoutsRepository.saveSession({ id: newId(), plannedId: planned.id, title: "A", date: "2026-07-06", location: "gym", minutes: 60, note: "", calories: 300, caloriesSource: "manual", exercises: [{ id: newId(), exerciseId: program.templates[0].exercises[0].exerciseId, note: "", sets }] });
  await bodyRepository.saveType({ id: newId(), name: "Forearm" });
  await bodyRepository.saveMeasurements("2026-07-06", [{ type: "weight", value: 80.5 }]);
  await bodyRepository.addPhoto(new File(["photo"], "photo.webp"), { date: "2026-07-06", note: "" }, async (_, f) => f.name);
  const [photo] = await bodyRepository.listPhotos();
  const foodId = newId();
  await foodsRepository.save(foodId, { name: "Bar", group: "sweets", unit: "g", per100: { ...NO_NUTRIENTS, calories: 380 } }, [{ id: newId(), key: null, name: "Bar", amount: 50 }]);
  await recipesRepository.save({ id: newId(), name: "Dish", note: "", servings: 2, cookedWeight: 400, ingredients: [{ id: newId(), foodId, amount: 300 }] });
  const moment = { date: "2026-07-06", time: "09:00" };
  await foodLogRepository.saveEntry({ ...NO_NUTRIENTS, ...moment, id: newId(), kind: "food", sourceId: foodId, name: "Bar", amount: 50, unit: "g", portionName: "Bar", portionAmount: 50, calories: 190 });
  await foodLogRepository.saveWater({ ...moment, id: newId(), amount: 250 });
  await foodLogRepository.saveActivityType({ id: newId(), name: "Fishing", met: 3 });
  await foodLogRepository.saveActivity({ ...moment, id: newId(), typeId: "walking", minutes: 30, calories: 100, note: "" });
  await targetsRepository.saveProfile({ sex: "male", birthDate: "1990-01-01", height: 180, activity: "light", goal: "maintain", pace: 0 });
  await targetsRepository.saveTarget("2026-07-01", { ...NO_NUTRIENTS, calories: 2400, water: 2600 }, "profile");
  return { file, photo };
}

const dump = async () => Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await db.select(`SELECT * FROM ${t} ORDER BY id`)])));

describe("backup", () => {
  it("knows every table and the last migration", async () => {
    const tables = await db.select<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
    expect([...TABLES].sort()).toEqual(tables.map((t) => t.name).sort());
    expect(SCHEMA_VERSION).toBe(readdirSync("src-tauri/migrations").filter((f) => f.endsWith(".sql")).length);
  });

  it("puts everything back into another database", async () => {
    const { file, photo } = await fill();
    const before = await dump();
    const { backup, missing } = await createBackup(async () => "aGVsbG8=");
    expect(missing).toEqual([]);

    db = createSqliteClient();
    setDbClient(db);
    await projectsRepository.create({ name: "Replaced", color: "#000000" });
    const stored: string[][] = [];
    await restoreBackup(parseBackup(JSON.stringify(backup)), async (...args) => void stored.push(args));
    expect(await dump()).toEqual(before);
    expect(stored).toEqual([
      [file.id, "a.txt", "aGVsbG8="],
      [photo.id, "photo.webp", "aGVsbG8="],
    ]);
  });

  it("restores a copy made before there were workouts", async () => {
    await fill();
    const { backup } = await createBackup(null);
    const { settings, event_categories, projects, tags, day_label_types, habits, events, tasks, event_exceptions, task_tags, checklist_items, day_labels, attachments, habit_logs, time_blocks } = backup.tables;
    const old = { ...backup, schema: 4, tables: { settings, event_categories, projects, tags, day_label_types, habits, events: [events![0]], tasks, event_exceptions, task_tags, checklist_items, day_labels, attachments, habit_logs, time_blocks } };
    // The planned workout refers to an event that the copy does not have.
    await restoreBackup(parseBackup(JSON.stringify(old)), async () => {});
    expect(await workoutsRepository.listPlanned()).toEqual([]);
    expect(await eventsRepository.listAll()).toHaveLength(1);
    expect(await taskStatusesRepository.list()).toHaveLength(3);
  });

  it("can leave files out and names the missing ones", async () => {
    await fill();
    expect((await createBackup(null)).backup.files).toEqual({});
    expect(await createBackup(async () => null)).toMatchObject({ missing: ["a.txt", "photo.webp"], backup: { files: {} } });
  });

  it("changes nothing when a row does not fit", async () => {
    await fill();
    const before = await dump();
    const { backup } = await createBackup(null);
    // A tag of a task that does not exist.
    const broken: Backup = { ...backup, tables: { ...backup.tables, task_tags: [{ ...backup.tables.task_tags![0], task_id: "nowhere" }] } };
    await expect(restoreBackup(broken, async () => {})).rejects.toThrow();
    expect(await dump()).toEqual(before);
  });

  it("changes nothing when a file cannot be stored", async () => {
    await fill();
    const before = await dump();
    const { backup } = await createBackup(async () => "aGVsbG8=");
    await expect(restoreBackup(backup, () => Promise.reject(new Error("disk full")))).rejects.toThrow("disk full");
    expect(await dump()).toEqual(before);
  });

  it("refuses files that are not a usable copy", async () => {
    const { backup } = await createBackup(null);
    const problem = (data: unknown) => {
      try {
        parseBackup(typeof data === "string" ? data : JSON.stringify(data));
      } catch (err) {
        return err instanceof BackupError ? err.problem : err;
      }
    };
    expect(problem("hello")).toBe("notBackup");
    expect(problem("[]")).toBe("notBackup");
    expect(problem({ tables: {} })).toBe("notBackup");
    expect(problem({ ...backup, schema: SCHEMA_VERSION + 1 })).toBe("newer");
    expect(problem({ ...backup, tables: { ...backup.tables, tasks: undefined } })).toBe("damaged");
    expect(problem({ ...backup, tables: { ...backup.tables, tasks: [{ id: "x", title: { a: 1 } }] } })).toBe("damaged");
    expect(problem({ ...backup, tables: { ...backup.tables, events: [{ id: "x", rrule: "FREQ=DAILY;INTERVAL=0" }] } })).toBe("damaged");
    expect(problem(backup)).toBeUndefined();
  });
});
