import { beforeEach, describe, expect, it } from "vitest";
import { createSqliteClient } from "../../dev/sqliteClient";
import { projectsRepository, tagsRepository } from "./colorListRepository";
import { setDbClient } from "./db";
import { eventsRepository, type EventInput } from "./eventsRepository";
import { settingsRepository } from "./settingsRepository";
import { tasksRepository, type TaskInput } from "./tasksRepository";

const TZ = "Europe/Bratislava";

beforeEach(() => {
  setDbClient(createSqliteClient());
});

const timed = (start: string, end: string, title = "Meeting"): EventInput => ({
  title,
  description: "",
  location: "",
  categoryId: null,
  allDay: false,
  start,
  end,
  timeZone: TZ,
  rrule: null,
  reminders: [],
});

const allDay = (start: string, end: string, title = "Trip"): EventInput => ({ ...timed(start, end, title), allDay: true });

const RANGE = {
  startInstant: "2026-12-07T23:00:00Z",
  endInstant: "2026-12-14T23:00:00Z",
  startDate: "2026-12-08",
  endDate: "2026-12-14",
};

describe("migrations", () => {
  it("apply cleanly and settings still work", async () => {
    await settingsRepository.set("language", "en");
    expect(await settingsRepository.getAll()).toEqual({ language: "en" });
  });
});

describe("eventsRepository", () => {
  it("returns events overlapping the range", async () => {
    await eventsRepository.create(timed("2026-12-09T08:00:00Z", "2026-12-09T09:00:00Z", "inside"));
    await eventsRepository.create(timed("2026-12-07T22:00:00Z", "2026-12-08T00:30:00Z", "overlaps start"));
    await eventsRepository.create(timed("2026-12-20T08:00:00Z", "2026-12-20T09:00:00Z", "outside"));
    await eventsRepository.create(allDay("2026-12-01", "2026-12-08", "trip ends in range"));
    await eventsRepository.create(allDay("2026-12-15", "2026-12-16", "trip after"));

    const titles = (await eventsRepository.listInRange(RANGE)).map((e) => e.title).sort();
    expect(titles).toEqual(["inside", "overlaps start", "trip ends in range"]);
  });

  it("round-trips all-day and timed fields", async () => {
    const created = await eventsRepository.create(allDay("2026-12-10", "2026-12-12"));
    expect(await eventsRepository.get(created.id)).toEqual({ ...created, occurrenceDate: null });

    await eventsRepository.update(created.id, timed("2026-12-10T08:00:00Z", "2026-12-10T10:00:00Z", "Now timed"));
    const updated = await eventsRepository.get(created.id);
    expect(updated).toMatchObject({ allDay: false, start: "2026-12-10T08:00:00Z", title: "Now timed" });
  });

  it("soft deletes and restores", async () => {
    const e = await eventsRepository.create(timed("2026-12-09T08:00:00Z", "2026-12-09T09:00:00Z"));
    await eventsRepository.remove(e.id);
    expect(await eventsRepository.get(e.id)).toBeNull();
    expect(await eventsRepository.listInRange(RANGE)).toHaveLength(0);
    await eventsRepository.restore(e.id);
    expect(await eventsRepository.get(e.id)).not.toBeNull();
  });

  it("searches case-insensitively in Cyrillic", async () => {
    await eventsRepository.create(timed("2026-12-09T08:00:00Z", "2026-12-09T09:00:00Z", "Встреча с Ёлкиным"));
    expect(await eventsRepository.search("ВСТРЕЧА елкин")).toHaveLength(1);
    expect(await eventsRepository.search("отпуск")).toHaveLength(0);
  });
});

const task = (title: string, patch: Partial<TaskInput> = {}): TaskInput => ({
  title,
  description: "",
  projectId: null,
  priority: 0,
  dueDate: null,
  dueAt: null,
  timeZone: TZ,
  rrule: null,
  ...patch,
});

describe("tasksRepository", () => {
  it("creates tasks with tags and keeps creation order", async () => {
    const urgent = await tagsRepository.create({ name: "urgent", color: "#ef4444" });
    await tasksRepository.create(task("first"), [urgent.id]);
    await tasksRepository.create(task("second", { priority: 3, dueDate: "2026-12-09" }));
    const tasks = await tasksRepository.list();
    expect(tasks.map((t) => t.title)).toEqual(["first", "second"]);
    expect(tasks[0].tagIds).toEqual([urgent.id]);
    expect(tasks[1]).toMatchObject({ priority: 3, dueDate: "2026-12-09", completedAt: null });
  });

  it("replaces tags and revives removed links", async () => {
    const a = await tagsRepository.create({ name: "a", color: "#000000" });
    const b = await tagsRepository.create({ name: "b", color: "#000000" });
    const t = await tasksRepository.create(task("x"), [a.id]);
    await tasksRepository.setTags(t.id, [b.id]);
    expect((await tasksRepository.get(t.id))?.tagIds).toEqual([b.id]);
    await tasksRepository.setTags(t.id, [a.id, b.id]);
    expect((await tasksRepository.get(t.id))?.tagIds.sort()).toEqual([a.id, b.id].sort());
  });

  it("hides deleted tags and projects on tasks", async () => {
    const tag = await tagsRepository.create({ name: "gone", color: "#000000" });
    const project = await projectsRepository.create({ name: "Home", color: "#000000" });
    await tasksRepository.create(task("x", { projectId: project.id }), [tag.id]);
    await tagsRepository.remove(tag.id);
    await projectsRepository.remove(project.id);
    const [t] = await tasksRepository.list();
    expect(t.tagIds).toEqual([]);
    expect(t.projectId).toBeNull();
  });

  it("completes and reopens", async () => {
    const t = await tasksRepository.create(task("x"));
    await tasksRepository.setCompleted(t.id, true);
    expect((await tasksRepository.get(t.id))?.completedAt).not.toBeNull();
    await tasksRepository.setCompleted(t.id, false);
    expect((await tasksRepository.get(t.id))?.completedAt).toBeNull();
  });

  it("counts checklist progress", async () => {
    const t = await tasksRepository.create(task("x"));
    const one = await tasksRepository.addChecklistItem(t.id, "one");
    const two = await tasksRepository.addChecklistItem(t.id, "two");
    await tasksRepository.updateChecklistItem(one.id, { done: true });
    await tasksRepository.removeChecklistItem(two.id);
    expect(await tasksRepository.get(t.id)).toMatchObject({ checklistTotal: 1, checklistDone: 1 });
    expect(await tasksRepository.listChecklist(t.id)).toEqual([{ id: one.id, title: "one", done: true }]);
  });

  it("soft deletes and restores", async () => {
    const t = await tasksRepository.create(task("x"));
    await tasksRepository.remove(t.id);
    expect(await tasksRepository.list()).toHaveLength(0);
    await tasksRepository.restore(t.id);
    expect(await tasksRepository.list()).toHaveLength(1);
  });
});
