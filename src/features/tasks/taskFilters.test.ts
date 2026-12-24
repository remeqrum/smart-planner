import { describe, expect, it } from "vitest";
import type { Task } from "../../data/tasksRepository";
import { DEFAULT_FILTER, dueBucket, filterTasks, groupTasks, sortTasks } from "./taskFilters";

const TODAY = "2026-12-09";
let n = 0;
const task = (patch: Partial<Task>): Task => ({
  id: `t${++n}`,
  title: "Task",
  description: "",
  projectId: null,
  priority: 0,
  dueDate: null,
  dueAt: null,
  timeZone: "Europe/Bratislava",
  rrule: null,
  completedAt: null,
  statusId: null,
  boardOrder: 0,
  createdAt: `2026-12-01T00:00:0${n % 10}Z`,
  tagIds: [],
  checklistTotal: 0,
  checklistDone: 0,
  attachments: 0,
  ...patch,
});

const overdue = task({ title: "overdue", dueDate: "2026-12-01", priority: 1 });
const today = task({ title: "today", dueDate: TODAY, priority: 3, projectId: "p1", tagIds: ["g1"] });
const later = task({ title: "later", dueDate: "2027-01-10" });
const undated = task({ title: "undated", priority: 2, projectId: "p1" });
const done = task({ title: "done", dueDate: "2026-12-02", completedAt: "2026-12-03T10:00:00Z" });
const all = [overdue, today, later, undated, done];
const titles = (list: Task[]) => list.map((t) => t.title);

describe("filterTasks", () => {
  it("shows active tasks by default", () => {
    expect(titles(filterTasks(all, DEFAULT_FILTER, TODAY))).toEqual(["overdue", "today", "later", "undated"]);
  });

  it("filters by project, inbox, tag and priority", () => {
    expect(titles(filterTasks(all, { ...DEFAULT_FILTER, scope: { kind: "project", id: "p1" } }, TODAY))).toEqual(["today", "undated"]);
    expect(titles(filterTasks(all, { ...DEFAULT_FILTER, scope: { kind: "inbox" } }, TODAY))).toEqual(["overdue", "later"]);
    expect(titles(filterTasks(all, { ...DEFAULT_FILTER, tagId: "g1" }, TODAY))).toEqual(["today"]);
    expect(titles(filterTasks(all, { ...DEFAULT_FILTER, priority: 2 }, TODAY))).toEqual(["undated"]);
  });

  it("filters by deadline and status", () => {
    expect(titles(filterTasks(all, { ...DEFAULT_FILTER, due: "overdue" }, TODAY))).toEqual(["overdue"]);
    expect(titles(filterTasks(all, { ...DEFAULT_FILTER, due: "today" }, TODAY))).toEqual(["overdue", "today"]);
    expect(titles(filterTasks(all, { ...DEFAULT_FILTER, due: "none" }, TODAY))).toEqual(["undated"]);
    expect(titles(filterTasks(all, { ...DEFAULT_FILTER, status: "completed" }, TODAY))).toEqual(["done"]);
  });
});

describe("sortTasks", () => {
  it("sorts by deadline with undated last", () => {
    expect(titles(sortTasks(all, "due", "ru"))).toEqual(["overdue", "done", "today", "later", "undated"]);
  });

  it("sorts by priority, then deadline", () => {
    expect(titles(sortTasks(all, "priority", "ru")).slice(0, 3)).toEqual(["today", "undated", "overdue"]);
  });

  it("puts a timed deadline before a date-only one on the same day", () => {
    const morning = task({ title: "morning", dueDate: TODAY, dueAt: "2026-12-09T07:00:00Z" });
    const anytime = task({ title: "anytime", dueDate: TODAY });
    expect(titles(sortTasks([anytime, morning], "due", "ru"))).toEqual(["morning", "anytime"]);
  });
});

describe("grouping", () => {
  it("buckets deadlines", () => {
    expect(dueBucket(overdue, TODAY)).toBe("overdue");
    expect(dueBucket(done, TODAY)).toBe("today");
    expect(dueBucket(task({ dueDate: "2026-12-10" }), TODAY)).toBe("tomorrow");
    expect(dueBucket(task({ dueDate: "2026-12-15" }), TODAY)).toBe("week");
    expect(dueBucket(later, TODAY)).toBe("later");
    expect(dueBucket(undated, TODAY)).toBe("none");
  });

  it("groups in a fixed order and drops empty groups", () => {
    const groups = groupTasks(sortTasks(all, "due", "ru"), "due", TODAY, []);
    expect(groups.map((g) => g.id)).toEqual(["due:overdue", "due:today", "due:later", "due:none"]);
    const byProject = groupTasks(all, "project", TODAY, ["p1"]);
    expect(byProject.map((g) => g.id)).toEqual(["project:", "project:p1"]);
  });
});
