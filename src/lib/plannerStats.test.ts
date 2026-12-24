import { describe, expect, it } from "vitest";
import type { EventOccurrence } from "../data/eventsRepository";
import type { Task } from "../data/tasksRepository";
import type { TaskBlock } from "../data/timeBlocksRepository";
import { comparedSpan, periodAt, taskStats, timeStats } from "./plannerStats";

const TZ = "Europe/Bratislava";
/** Wednesday. */
const TODAY = "2026-07-08";

describe("periods", () => {
  it("splits a week into days from the user's first weekday", () => {
    expect(periodAt("week", TODAY, 0, 1)).toMatchObject({ start: "2026-07-06", end: "2026-07-12" });
    expect(periodAt("week", TODAY, -1, 0)).toMatchObject({ start: "2026-06-28", end: "2026-07-04" });
    expect(periodAt("week", TODAY, 0, 1).buckets).toHaveLength(7);
  });

  it("covers whole months, quarters and years", () => {
    expect(periodAt("month", "2026-03-31", -1, 1)).toMatchObject({ start: "2026-02-01", end: "2026-02-28" });
    expect(periodAt("quarter", TODAY, 0, 1)).toMatchObject({ start: "2026-07-01", end: "2026-09-30" });
    expect(periodAt("quarter", TODAY, -3, 1)).toMatchObject({ start: "2025-10-01", end: "2025-12-31" });
    expect(periodAt("year", TODAY, 1, 1)).toMatchObject({ start: "2027-01-01", end: "2027-12-31" });
  });

  it("has buckets without gaps or overlaps", () => {
    for (const kind of ["week", "month", "quarter", "year"] as const) {
      const { start, end, buckets } = periodAt(kind, TODAY, 0, 1);
      expect(buckets[0].start).toBe(start);
      expect(buckets.at(-1)!.end).toBe(end);
      buckets.slice(1).forEach((b, i) => expect(Date.parse(b.start) - Date.parse(buckets[i].end)).toBe(86_400_000));
    }
  });

  it("compares an unfinished period with the same part of the previous one", () => {
    const at = (offset: number) => periodAt("month", TODAY, offset, 1);
    expect(comparedSpan(at(0), at(-1), TODAY)).toEqual({ start: "2026-06-01", end: "2026-06-08" });
    expect(comparedSpan(at(-1), at(-2), TODAY)).toMatchObject({ start: "2026-05-01", end: "2026-05-31" });
    const march = periodAt("month", "2026-03-31", 0, 1);
    expect(comparedSpan(march, periodAt("month", "2026-03-31", -1, 1), "2026-03-31").end).toBe("2026-02-28");
  });
});

const task = (completedAt: string | null, more: Partial<Task> = {}) => ({ projectId: null, dueDate: null, dueAt: null, completedAt, ...more }) as Task;

describe("task statistics", () => {
  const week = periodAt("week", TODAY, 0, 1);

  it("counts completed tasks by local day, deadline and project", () => {
    const stats = taskStats(
      [
        // 00:30 on Tuesday in Bratislava, still Monday in UTC.
        task("2026-07-06T22:30:00Z", { projectId: "a" }),
        task("2026-07-08T10:00:00Z", { projectId: "a", dueDate: "2026-07-08" }),
        task("2026-07-08T10:00:00Z", { dueDate: "2026-07-07" }),
        task("2026-07-08T10:00:00Z", { dueDate: "2026-07-08", dueAt: "2026-07-08T09:00:00Z" }),
        task("2026-07-01T10:00:00Z"),
        task(null, { dueDate: "2026-07-07" }),
      ],
      week,
      week.buckets,
      TZ,
    );
    expect(stats).toMatchObject({ completed: 4, late: 2 });
    expect(stats.buckets.slice(0, 3)).toEqual([
      { onTime: 0, late: 0 },
      { onTime: 1, late: 0 },
      { onTime: 1, late: 2 },
    ]);
    expect(stats.byProject).toEqual([
      { id: "a", value: 2 },
      { id: null, value: 2 },
    ]);
  });
});

describe("time statistics", () => {
  const week = periodAt("week", TODAY, 0, 1);
  const event = (start: string, end: string, categoryId: string | null = null, allDay = false) => ({ start, end, categoryId, allDay }) as EventOccurrence;
  const block = (taskId: string, start: string, end: string, projectId: string | null = null) => ({ taskId, start, end, projectId }) as TaskBlock;

  it("sums events and blocks by day, category, project and tag", () => {
    const stats = timeStats(
      [
        // 23:00 to 01:00 over midnight.
        event("2026-07-06T21:00:00Z", "2026-07-06T23:00:00Z", "work"),
        // Only an hour of it is in this week.
        event("2026-07-05T21:00:00Z", "2026-07-05T23:00:00Z"),
        event("2026-07-07", "2026-07-09", "work", true),
      ],
      [block("t1", "2026-07-08T08:00:00Z", "2026-07-08T09:30:00Z", "home"), block("t2", "2026-07-20T08:00:00Z", "2026-07-20T09:30:00Z")],
      new Map([["t1", ["x", "y"]]]),
      week,
      week.buckets,
      TZ,
    );
    expect(stats.total).toBe(120 + 60 + 90);
    expect(stats.buckets.slice(0, 3)).toEqual([
      { events: 120, blocks: 0 },
      { events: 60, blocks: 0 },
      { events: 0, blocks: 90 },
    ]);
    expect(stats.byCategory).toEqual([
      { id: "work", value: 120 },
      { id: null, value: 60 },
    ]);
    expect(stats.byProject).toEqual([{ id: "home", value: 90 }]);
    expect(stats.byTag).toEqual([
      { id: "x", value: 90 },
      { id: "y", value: 90 },
    ]);
  });
});
