import { beforeEach, describe, expect, it } from "vitest";
import { createSqliteClient } from "../../dev/sqliteClient";
import { scheduleProgram } from "../lib/programSchedule";
import { setsFromPlan } from "../lib/workoutLog";
import { NO_VALUES, type WorkoutSession, type WorkoutTemplate } from "../lib/workouts";
import { bodyRepository } from "./bodyRepository";
import { setDbClient } from "./db";
import { eventsRepository } from "./eventsRepository";
import { EXERCISE_LIBRARY, libraryId } from "./exerciseLibrary";
import { exercisesRepository, type ExerciseInput } from "./exercisesRepository";
import { programFromPreset, PROGRAM_LIBRARY } from "./programLibrary";
import { copyProgram, copyTemplate, programsRepository } from "./programsRepository";
import { newId } from "./records";
import { workoutsRepository, type PlanInput } from "./workoutsRepository";

const TZ = "Europe/Bratislava";

beforeEach(() => {
  setDbClient(createSqliteClient());
});

const template = (name = "Legs"): WorkoutTemplate => ({
  id: newId(),
  programId: null,
  name,
  note: "",
  exercises: [
    { ...NO_VALUES, id: newId(), exerciseId: libraryId(1), sets: 3, reps: 8, weight: 60, rest: 120, note: "slow" },
    { ...NO_VALUES, id: newId(), exerciseId: libraryId(13), sets: 2, reps: 15, band: "medium", rest: null, note: "" },
  ],
});

const plan = (date: string, extra: Partial<PlanInput> = {}): PlanInput => ({ title: "Legs", date, time: "18:00", minutes: 60, templateId: null, programId: null, location: "gym", reminders: [60], ...extra });

const session = (extra: Partial<WorkoutSession> = {}): WorkoutSession => ({
  id: newId(),
  plannedId: null,
  title: "Legs",
  date: "2026-12-20",
  location: "gym",
  minutes: 55,
  note: "",
  calories: 300,
  caloriesSource: "estimated",
  exercises: [{ id: newId(), exerciseId: libraryId(1), note: "", sets: setsFromPlan(template().exercises[0], null, newId) }],
  ...extra,
});

describe("exercisesRepository", () => {
  const input: ExerciseInput = { name: "Zercher squat", type: "weight", primary: ["quads"], secondary: ["core"], equipment: ["barbell"], location: "gym", description: "Bar in the elbows." };
  const get = async (id: string, language: "ru" | "en" = "en") => (await exercisesRepository.list(language)).find((e) => e.id === id)!;

  it("lists the library in the language of the app", async () => {
    const list = await exercisesRepository.list("ru");
    expect(list).toHaveLength(EXERCISE_LIBRARY.length);
    expect((await get(libraryId(1), "ru")).name).toBe(EXERCISE_LIBRARY[0].name.ru);
    expect((await get(libraryId(1), "en")).name).toBe(EXERCISE_LIBRARY[0].name.en);
  });

  it("hides, changes and resets a built-in exercise", async () => {
    const id = libraryId(1);
    await exercisesRepository.setHidden(await get(id), true);
    expect(await get(id)).toMatchObject({ hidden: true, changed: false, name: EXERCISE_LIBRARY[0].name.en });

    await exercisesRepository.update(await get(id), { ...input, name: "My squat" });
    expect(await get(id)).toMatchObject({ hidden: true, changed: true, name: "My squat", equipment: ["barbell"] });
    await exercisesRepository.setHidden(await get(id), false);
    expect(await get(id)).toMatchObject({ hidden: false, name: "My squat" });

    await exercisesRepository.reset(await get(id));
    expect(await get(id)).toMatchObject({ hidden: false, changed: false, name: EXERCISE_LIBRARY[0].name.en });
  });

  it("keeps a deleted custom exercise for old workouts", async () => {
    const id = await exercisesRepository.create(input);
    expect(await get(id)).toMatchObject({ ...input, builtin: false, deleted: false });
    await exercisesRepository.remove(id);
    expect(await get(id)).toMatchObject({ name: "Zercher squat", deleted: true });
    await exercisesRepository.restore(id);
    expect((await get(id)).deleted).toBe(false);
  });

  it("knows whether an exercise is used", async () => {
    expect(await exercisesRepository.isUsed(libraryId(1))).toBe(false);
    await programsRepository.saveTemplate(template());
    expect(await exercisesRepository.isUsed(libraryId(1))).toBe(true);
    expect(await exercisesRepository.isUsed(libraryId(2))).toBe(false);
  });
});

describe("programsRepository", () => {
  it("saves a template with the order of its exercises", async () => {
    const first = template();
    await programsRepository.saveTemplate(first);
    await programsRepository.saveTemplate(template("Second"));
    expect((await programsRepository.listTemplates()).map((t) => t.name)).toEqual(["Legs", "Second"]);
    expect((await programsRepository.listTemplates())[0]).toEqual(first);

    const changed = { ...first, name: "Heavy legs", exercises: [first.exercises[1], { ...first.exercises[0], weight: 70 }] };
    await programsRepository.saveTemplate(changed);
    expect((await programsRepository.listTemplates())[0]).toEqual(changed);

    await programsRepository.saveTemplate({ ...changed, exercises: [] });
    expect((await programsRepository.getTemplate(first.id))!.exercises).toEqual([]);
  });

  it("still finds a deleted template by id", async () => {
    const one = template();
    await programsRepository.saveTemplate(one);
    await programsRepository.removeTemplate(one.id);
    expect(await programsRepository.listTemplates()).toEqual([]);
    expect(await programsRepository.getTemplate(one.id)).toEqual(one);
    await programsRepository.restoreTemplate(one.id);
    expect(await programsRepository.listTemplates()).toEqual([one]);
  });

  it("copies get ids of their own", () => {
    const one = template();
    const copy = copyTemplate(one, { name: "Copy" });
    expect(copy).toMatchObject({ name: "Copy", programId: null });
    expect(copy.id).not.toBe(one.id);
    expect(copy.exercises.map((e) => e.id)).not.toEqual(one.exercises.map((e) => e.id));
  });

  it("saves every ready-made program and its copy", async () => {
    for (const preset of PROGRAM_LIBRARY) {
      const program = programFromPreset(preset, "ru");
      await programsRepository.saveProgram(program);
      await programsRepository.saveProgram(copyProgram(program, "Copy"));
      const [stored, copy] = (await programsRepository.listPrograms()).slice(-2);
      expect(stored).toEqual(program);
      expect(copy.days.map((d) => copy.templates.findIndex((t) => t.id === d.templateId))).toEqual(program.days.map((d) => program.templates.findIndex((t) => t.id === d.templateId)));
    }
    expect(await programsRepository.listTemplates()).toEqual([]);
  });

  it("forgets removed workouts and days", async () => {
    const program = programFromPreset(PROGRAM_LIBRARY[0], "en");
    await programsRepository.saveProgram(program);
    const smaller = { ...program, templates: program.templates.slice(0, 1), days: program.days.slice(0, 1) };
    await programsRepository.saveProgram(smaller);
    expect(await programsRepository.listPrograms()).toEqual([smaller]);
  });
});

describe("ready-made programs", () => {
  const exercises = new Map(EXERCISE_LIBRARY.map((e) => [libraryId(e.number), e]));

  it.each(PROGRAM_LIBRARY.map((p) => [p.id, p] as const))("%s fits its description", (_, preset) => {
    const program = programFromPreset(preset, "en");
    expect(preset.schedule).toHaveLength(preset.cycleWeeks);
    expect(preset.weeks % preset.cycleWeeks).toBe(0);
    expect(scheduleProgram(program, "2026-12-28")).toHaveLength((program.days.length * preset.weeks) / preset.cycleWeeks);
    // Every workout is used.
    expect(new Set(program.days.map((d) => d.templateId)).size).toBe(program.templates.length);
    for (const e of program.templates.flatMap((t) => t.exercises)) {
      const exercise = exercises.get(e.exerciseId)!;
      const timed = exercise.type === "time" || exercise.type === "cardio";
      expect([exercise.key, timed ? e.seconds !== null : e.reps !== null]).toEqual([exercise.key, true]);
      if (preset.location === "home") {
        expect(exercise.location).not.toBe("gym");
        expect(exercise.equipment.every((q) => ["bodyweight", "bands", "mat"].includes(q))).toBe(true);
      }
    }
  });
});

describe("workoutsRepository", () => {
  it("plans workouts as events", async () => {
    await workoutsRepository.plan([plan("2026-12-28"), plan("2026-12-26", { time: "", title: "Run", location: "home" })], TZ);
    const planned = await workoutsRepository.listPlanned();
    expect(planned.map((w) => [w.title, w.date, w.allDay, w.location, w.reminders, w.sessionId])).toEqual([
      ["Run", "2026-12-26", true, "home", [60], null],
      ["Legs", "2026-12-28", false, "gym", [60], null],
    ]);
    const event = await eventsRepository.get(planned[1].eventId);
    expect(event).toMatchObject({ title: "Legs", start: "2026-12-28T17:00:00Z", end: "2026-12-28T18:00:00Z", reminders: [60] });
  });

  it("follows the event when it is moved, deleted and restored", async () => {
    await workoutsRepository.plan([plan("2026-12-28")], TZ);
    const [workout] = await workoutsRepository.listPlanned();
    const { id: _id, occurrenceDate: _date, ...event } = (await eventsRepository.get(workout.eventId))!;
    await eventsRepository.update(workout.eventId, { ...event, start: "2026-12-29T09:00:00Z", end: "2026-12-29T10:00:00Z" });
    expect((await workoutsRepository.listPlanned())[0]).toMatchObject({ id: workout.id, date: "2026-12-29" });

    const undo = await workoutsRepository.removePlanned([workout]);
    expect(await workoutsRepository.listPlanned()).toEqual([]);
    await undo();
    expect(await workoutsRepository.listPlanned()).toHaveLength(1);
  });

  it("marks workouts that were planned together and replaces them in one step", async () => {
    await workoutsRepository.plan([plan("2026-12-20")], TZ);
    await workoutsRepository.plan([plan("2026-12-28"), plan("2026-12-30")], TZ);
    const before = await workoutsRepository.listPlanned();
    expect(before[0].seriesId).toBeNull();
    expect(before[1].seriesId).not.toBeNull();
    expect(before[2].seriesId).toBe(before[1].seriesId);

    const undo = await workoutsRepository.plan([plan("2027-01-04")], TZ, before.slice(1));
    expect((await workoutsRepository.listPlanned()).map((w) => w.date)).toEqual(["2026-12-20", "2027-01-04"]);
    await undo();
    expect(await workoutsRepository.listPlanned()).toEqual(before);
  });

  it("changes planned workouts", async () => {
    await workoutsRepository.plan([plan("2026-12-28")], TZ);
    const [workout] = await workoutsRepository.listPlanned();
    await workoutsRepository.updatePlanned([{ workout, input: plan("2026-12-30", { title: "New", time: "", location: "home", reminders: [] }) }], TZ);
    expect((await workoutsRepository.listPlanned())[0]).toMatchObject({ title: "New", allDay: true, start: "2026-12-30", location: "home", reminders: [] });
  });

  it("stores results and marks the planned workout as done", async () => {
    await workoutsRepository.plan([plan("2026-12-20")], TZ);
    const [workout] = await workoutsRepository.listPlanned();
    const log = session({ plannedId: workout.id });
    await workoutsRepository.saveSession(log);
    expect(await workoutsRepository.listSessions()).toEqual([log]);
    expect((await workoutsRepository.listPlanned())[0].sessionId).toBe(log.id);

    const [exercise] = log.exercises;
    const changed: WorkoutSession = { ...log, calories: null, caloriesSource: null, exercises: [{ ...exercise, sets: [{ ...exercise.sets[2], done: true, reps: 9 }, exercise.sets[0]] }] };
    await workoutsRepository.saveSession(changed);
    expect(await workoutsRepository.listSessions()).toEqual([changed]);

    await workoutsRepository.removeSession(log.id);
    expect(await workoutsRepository.listSessions()).toEqual([]);
    expect((await workoutsRepository.listPlanned())[0].sessionId).toBeNull();
    await workoutsRepository.restoreSession(log.id);
    expect(await workoutsRepository.listSessions()).toEqual([changed]);
  });

  it("lists the newest workout first", async () => {
    await workoutsRepository.saveSession(session({ date: "2026-12-01", title: "old" }));
    await workoutsRepository.saveSession(session({ date: "2026-12-20", title: "new" }));
    await workoutsRepository.saveSession(session({ date: "2026-12-10", title: "middle" }));
    expect((await workoutsRepository.listSessions()).map((s) => s.title)).toEqual(["new", "middle", "old"]);
  });
});

describe("bodyRepository", () => {
  it("keeps one value per type and day", async () => {
    await bodyRepository.saveMeasurements("2026-12-20", [{ type: "weight", value: 80 }, { type: "waist", value: 84 }]);
    await bodyRepository.saveMeasurements("2026-12-20", [{ type: "weight", value: 79.5 }]);
    await bodyRepository.saveMeasurements("2026-12-10", [{ type: "weight", value: 81 }]);
    const list = await bodyRepository.listMeasurements();
    expect(list.filter((m) => m.type === "weight").map((m) => [m.date, m.value])).toEqual([
      ["2026-12-10", 81],
      ["2026-12-20", 79.5],
    ]);

    await bodyRepository.removeMeasurement(list[0].id);
    expect(await bodyRepository.listMeasurements()).toHaveLength(2);
    // Entering a value again brings the deleted row back.
    await bodyRepository.saveMeasurements(list[0].date, [{ type: list[0].type, value: 82 }]);
    expect(await bodyRepository.listMeasurements()).toHaveLength(3);
  });

  it("stores custom measurements and photos", async () => {
    const type = { id: newId(), name: "Forearm" };
    await bodyRepository.saveType(type);
    expect(await bodyRepository.listTypes()).toEqual([type]);
    await bodyRepository.addPhoto(new File(["123"], "a.webp"), { date: "2026-12-20", note: " front " }, async (_, f) => f.name);
    const [photo] = await bodyRepository.listPhotos();
    expect(photo).toMatchObject({ date: "2026-12-20", name: "a.webp", size: 3, note: "front" });
    await bodyRepository.removePhoto(photo.id);
    expect(await bodyRepository.listPhotos()).toEqual([]);
    await bodyRepository.restorePhoto(photo.id);
    expect(await bodyRepository.listPhotos()).toEqual([photo]);
  });
});
