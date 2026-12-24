import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { createSqliteClient } from "../../dev/sqliteClient";
import { htmlToText } from "../lib/richText";
import { todayDate } from "../lib/time";
import { attachmentsRepository } from "./attachmentsRepository";
import { setDbClient } from "./db";
import { habitsRepository } from "./habitsRepository";
import { statusIdOf, taskStatusesRepository } from "./taskStatusesRepository";
import { tasksRepository, type TaskInput } from "./tasksRepository";
import { timeBlocksRepository } from "./timeBlocksRepository";

const TZ = "Europe/Bratislava";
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

beforeEach(() => {
  setDbClient(createSqliteClient());
});

describe("migration 4", () => {
  it("turns plain descriptions into HTML", () => {
    const db = new DatabaseSync(":memory:");
    const dir = "src-tauri/migrations/";
    const files = readdirSync(dir).sort();
    const run = (file: string) => db.exec(readFileSync(dir + file, "utf8"));
    files.filter((f) => f < "0004").forEach(run);
    const insert = db.prepare("INSERT INTO tasks (id, title, description, time_zone, sort_order, created_at, updated_at) VALUES (?, 'x', ?, 'UTC', ?, '', '')");
    insert.run("a", "1 < 2 & 3\r\nsecond line", 7);
    insert.run("b", "", 8);
    files.filter((f) => f.startsWith("0004")).forEach(run);
    const rows = db.prepare("SELECT description, board_order FROM tasks ORDER BY id").all() as { description: string; board_order: number }[];
    expect(rows[0].description).toBe("<p>1 &lt; 2 &amp; 3</p><p>second line</p>");
    expect(htmlToText(rows[0].description)).toBe("1 < 2 & 3\nsecond line");
    expect(rows[0].board_order).toBe(7);
    expect(rows[1].description).toBe("");
    db.close();
  });
});

describe("task board", () => {
  const board = async (statusId: string) => {
    const statuses = await taskStatusesRepository.list();
    const tasks = await tasksRepository.list();
    return tasks
      .filter((t) => statusIdOf(t, statuses) === statusId)
      .sort((a, b) => a.boardOrder - b.boardOrder)
      .map((t) => t.title);
  };

  it("starts with three columns and keeps done last", async () => {
    expect((await taskStatusesRepository.list()).map((s) => s.builtin)).toEqual(["todo", "doing", "done"]);
    const review = await taskStatusesRepository.create(" Review ");
    expect((await taskStatusesRepository.list()).map((s) => s.name || s.builtin)).toEqual(["todo", "doing", "Review", "done"]);
    const [todo, doing] = await taskStatusesRepository.list();
    await taskStatusesRepository.reorder([review.id, todo.id, doing.id]);
    expect((await taskStatusesRepository.list()).map((s) => s.name || s.builtin)).toEqual(["Review", "todo", "doing", "done"]);
  });

  it("puts tasks between their neighbours", async () => {
    const [todo, doing] = await taskStatusesRepository.list();
    const [a, b, c] = [await tasksRepository.create(task("a")), await tasksRepository.create(task("b")), await tasksRepository.create(task("c"))];
    expect(await board(todo.id)).toEqual(["a", "b", "c"]);
    await tasksRepository.moveOnBoard(c.id, todo.id, a.id, b.id);
    expect(await board(todo.id)).toEqual(["a", "c", "b"]);
    await tasksRepository.moveOnBoard(b.id, todo.id, null, a.id);
    expect(await board(todo.id)).toEqual(["b", "a", "c"]);
    await tasksRepository.moveOnBoard(a.id, doing.id, null, null);
    expect(await board(todo.id)).toEqual(["b", "c"]);
    expect(await board(doing.id)).toEqual(["a"]);
  });

  it("keeps the order after many moves to the same place", async () => {
    const [todo] = await taskStatusesRepository.list();
    const a = await tasksRepository.create(task("a"));
    let [x, y] = [await tasksRepository.create(task("x")), await tasksRepository.create(task("y"))];
    for (let i = 0; i < 60; i++) {
      await tasksRepository.moveOnBoard(y.id, todo.id, a.id, x.id);
      [x, y] = [y, x];
      expect(await board(todo.id)).toEqual(["a", x.title, y.title]);
    }
  });

  it("moves completed tasks to done and back to their column", async () => {
    const [todo, doing, done] = await taskStatusesRepository.list();
    const t = await tasksRepository.create(task("a", { statusId: doing.id }));
    expect(await board(doing.id)).toEqual(["a"]);
    await tasksRepository.setCompleted(t.id, true);
    expect(await board(done.id)).toEqual(["a"]);
    await tasksRepository.setCompleted(t.id, false);
    expect(await board(doing.id)).toEqual(["a"]);
    await taskStatusesRepository.remove(doing.id);
    expect(await board(todo.id)).toEqual(["a"]);
    await taskStatusesRepository.restore(doing.id);
    expect(await board(doing.id)).toEqual(["a"]);
  });

  it("keeps the column when an edit does not mention it", async () => {
    const [, doing] = await taskStatusesRepository.list();
    const t = await tasksRepository.create(task("a", { statusId: doing.id }));
    await tasksRepository.update(t.id, task("b"));
    expect((await tasksRepository.get(t.id))?.statusId).toBe(doing.id);
    await tasksRepository.update(t.id, task("b", { statusId: null }));
    expect((await tasksRepository.get(t.id))?.statusId).toBeNull();
  });

  it("leaves tasks in place when columns are added or moved", async () => {
    const [todo, doing] = await taskStatusesRepository.list();
    await tasksRepository.create(task("a"));
    const backlog = await taskStatusesRepository.create("Backlog");
    await taskStatusesRepository.reorder([backlog.id, doing.id, todo.id]);
    expect(await board(todo.id)).toEqual(["a"]);
    await taskStatusesRepository.remove(todo.id);
    expect(await board(backlog.id)).toEqual(["a"]);
  });

  it("removes the next repeat on reopening only while it is untouched", async () => {
    const open = async () => (await tasksRepository.list()).filter((x) => x.completedAt === null);
    const t = await tasksRepository.create(task("a", { dueDate: todayDate(), rrule: "FREQ=DAILY" }));
    await tasksRepository.addChecklistItem(t.id, "item");
    await tasksRepository.setCompleted(t.id, true);
    await tasksRepository.setCompleted(t.id, false);
    expect((await open()).map((x) => x.id)).toEqual([t.id]);

    await tasksRepository.setCompleted(t.id, true);
    const [next] = await open();
    await timeBlocksRepository.create({ taskId: next.id, start: "2026-12-25T10:00:00Z", end: "2026-12-25T11:00:00Z", timeZone: "UTC" });
    await tasksRepository.setCompleted(t.id, false);
    expect(await open()).toHaveLength(2);
    await tasksRepository.setCompleted(t.id, true);
    expect((await open()).map((x) => x.id)).toEqual([next.id]);
  });

  it("starts the next repeat in the first column", async () => {
    const [, doing] = await taskStatusesRepository.list();
    const t = await tasksRepository.create(task("a", { statusId: doing.id, dueDate: todayDate(), rrule: "FREQ=DAILY" }));
    await tasksRepository.setCompleted(t.id, true);
    const next = (await tasksRepository.list()).find((x) => x.completedAt === null);
    expect(next).toMatchObject({ title: "a", statusId: null });
  });
});

describe("task search", () => {
  it("looks at the text of a description, not at its markup", async () => {
    await tasksRepository.create(task("a", { description: '<p>Buy <strong>milk</strong> &amp; tea</p><p><a href="https://example.com">shop</a></p>' }));
    expect(await tasksRepository.search("milk & tea")).toHaveLength(1);
    expect(await tasksRepository.search("strong")).toHaveLength(0);
    expect(await tasksRepository.search("href")).toHaveLength(0);
  });
});

describe("timeBlocksRepository", () => {
  const block = (taskId: string, start: string, end: string) => ({ taskId, start: `2026-12-24T${start}:00Z`, end: `2026-12-24T${end}:00Z`, timeZone: TZ });

  it("lists blocks that overlap a range, with their task", async () => {
    const t = await tasksRepository.create(task("Report"));
    const id = await timeBlocksRepository.create(block(t.id, "10:00", "11:00"));
    await timeBlocksRepository.create(block(t.id, "08:00", "09:00"));
    const list = (from: string, to: string) => timeBlocksRepository.listInRange(`2026-12-24T${from}:00Z`, `2026-12-24T${to}:00Z`);
    expect(await list("09:00", "10:30")).toMatchObject([{ id, title: "Report", done: false }]);
    expect(await list("11:00", "12:00")).toEqual([]);
    expect((await list("00:00", "23:00")).map((b) => b.start.slice(11, 16))).toEqual(["08:00", "10:00"]);
    await tasksRepository.setCompleted(t.id, true);
    expect((await list("09:00", "10:30"))[0].done).toBe(true);
  });

  it("moves, removes and restores blocks", async () => {
    const t = await tasksRepository.create(task("Report"));
    const id = await timeBlocksRepository.create(block(t.id, "10:00", "11:00"));
    await timeBlocksRepository.move(id, block(t.id, "12:00", "14:00"));
    expect(await timeBlocksRepository.get(id)).toMatchObject({ start: "2026-12-24T12:00:00Z", end: "2026-12-24T14:00:00Z" });
    expect(await timeBlocksRepository.plannedTaskIds("2026-12-24T13:00:00Z")).toEqual([t.id]);
    expect(await timeBlocksRepository.plannedTaskIds("2026-12-24T14:00:00Z")).toEqual([]);
    await timeBlocksRepository.remove(id);
    expect(await timeBlocksRepository.listForTask(t.id)).toEqual([]);
    await timeBlocksRepository.restore(id);
    expect(await timeBlocksRepository.listForTask(t.id)).toHaveLength(1);
  });

  it("hides the blocks of a deleted task and brings them back with it", async () => {
    const t = await tasksRepository.create(task("Report"));
    await timeBlocksRepository.create(block(t.id, "10:00", "11:00"));
    await tasksRepository.remove(t.id);
    expect(await timeBlocksRepository.listForTask(t.id)).toEqual([]);
    await tasksRepository.restore(t.id);
    expect(await timeBlocksRepository.listForTask(t.id)).toHaveLength(1);
  });
});

describe("attachmentsRepository", () => {
  it("records stored files", async () => {
    const t = await tasksRepository.create(task("a"));
    const file = new File(["hello"], "a?.txt");
    const added = await attachmentsRepository.add(t.id, file, async () => "a_.txt");
    expect(await attachmentsRepository.listForTask(t.id)).toEqual([{ id: added.id, name: "a_.txt", size: 5 }]);
    expect((await tasksRepository.get(t.id))?.attachments).toBe(1);
    await attachmentsRepository.remove(added.id);
    expect(await attachmentsRepository.listForTask(t.id)).toEqual([]);
  });

  it("leaves no record when the file could not be stored", async () => {
    const t = await tasksRepository.create(task("a"));
    await expect(attachmentsRepository.add(t.id, new File([], "a"), () => Promise.reject(new Error("disk full")))).rejects.toThrow("disk full");
    expect(await attachmentsRepository.listForTask(t.id)).toEqual([]);
  });
});

describe("habitsRepository", () => {
  it("stores every kind of schedule", async () => {
    const base = { name: "Read", color: "#22c55e", startDate: "2026-12-01" };
    const a = await habitsRepository.create({ ...base, schedule: { kind: "daily" } });
    const b = await habitsRepository.create({ ...base, schedule: { kind: "weekdays", weekdays: [1, 3, 5] } });
    await habitsRepository.create({ ...base, schedule: { kind: "weekly", times: 3 } });
    expect((await habitsRepository.list()).map((h) => h.schedule)).toEqual([
      { kind: "daily" },
      { kind: "weekdays", weekdays: [1, 3, 5] },
      { kind: "weekly", times: 3 },
    ]);
    await habitsRepository.update(a.id, { ...base, name: " Walk ", schedule: { kind: "weekly", times: 2 } });
    await habitsRepository.remove(b.id);
    expect(await habitsRepository.list()).toMatchObject([{ name: "Walk", schedule: { kind: "weekly", times: 2 } }, { name: "Read" }]);
    await habitsRepository.restore(b.id);
    expect(await habitsRepository.list()).toHaveLength(3);
  });

  it("toggles a day without duplicate rows", async () => {
    const h = await habitsRepository.create({ name: "Read", color: "#22c55e", startDate: "2026-12-01", schedule: { kind: "daily" } });
    const dates = async () => [...((await habitsRepository.listLogs()).get(h.id) ?? [])];
    await habitsRepository.setDone(h.id, "2026-12-24", true);
    await habitsRepository.setDone(h.id, "2026-12-24", true);
    expect(await dates()).toEqual(["2026-12-24"]);
    await habitsRepository.setDone(h.id, "2026-12-24", false);
    expect(await dates()).toEqual([]);
    await habitsRepository.setDone(h.id, "2026-12-24", true);
    expect(await dates()).toEqual(["2026-12-24"]);
  });
});
