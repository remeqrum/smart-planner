import { describe, expect, it } from "vitest";
import type { TaskStatus } from "../../data/taskStatusesRepository";
import type { Task } from "../../data/tasksRepository";
import { boardColumns, placeOf } from "./boardModel";

const statuses: TaskStatus[] = [
  { id: "todo", name: "", builtin: "todo" },
  { id: "review", name: "Review", builtin: null },
  { id: "done", name: "", builtin: "done" },
];
const task = (id: string, patch: Partial<Task>) => ({ id, statusId: null, completedAt: null, boardOrder: 0, ...patch }) as Task;

describe("boardColumns", () => {
  const columns = boardColumns(
    [
      task("a", { boardOrder: 2 }),
      task("b", { boardOrder: 1 }),
      task("c", { statusId: "review" }),
      task("lost", { statusId: "deleted-column", boardOrder: 3 }),
      task("old", { statusId: "review", completedAt: "2026-12-01T10:00:00Z" }),
      task("new", { completedAt: "2026-12-02T10:00:00Z" }),
    ],
    statuses,
  );

  it("sorts tasks into columns", () => {
    expect(columns).toEqual({ todo: ["b", "a", "lost"], review: ["c"], done: ["new", "old"] });
  });

  it("finds the neighbours of a task", () => {
    expect(placeOf(columns, "a")).toEqual({ statusId: "todo", beforeId: "b", afterId: "lost" });
    expect(placeOf(columns, "c")).toEqual({ statusId: "review", beforeId: null, afterId: null });
    expect(placeOf(columns, "missing")).toBeNull();
  });
});
