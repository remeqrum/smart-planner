import { describe, expect, it } from "vitest";
import type { EventInput } from "../../data/eventsRepository";
import type { Task } from "../../data/tasksRepository";
import { colorsFor, itemRef, movedEvent, rangeOf, toBlockItem, toCalendarItem, toDueItem } from "./calendarMapping";

const TZ = "Europe/Bratislava";
const categories = new Map([["c1", { id: "c1", name: "Work", color: "#3b82f6" }]]);

const timed: EventInput = {
  title: "Call",
  description: "",
  location: "",
  categoryId: null,
  allDay: false,
  start: "2026-12-09T08:00:00Z",
  end: "2026-12-09T09:00:00Z",
  timeZone: TZ,
  rrule: null,
  reminders: [],
};

describe("calendar mapping", () => {
  it("makes all-day ends exclusive for FullCalendar", () => {
    const item = toCalendarItem({ ...timed, id: "1", occurrenceDate: null, allDay: true, start: "2026-12-24", end: "2026-12-26" }, categories);
    expect(item).toMatchObject({ start: "2026-12-24", end: "2026-12-27", allDay: true });
  });

  it("uses the category color with readable text", () => {
    expect(colorsFor("c1", categories)).toEqual({ color: "#3b82f6", contrastColor: "#1c1712" });
    expect(colorsFor("missing", categories).color).toBe("var(--color-primary)");
  });

  it("tells time blocks and deadlines from events", () => {
    const block = { id: "b1", taskId: "t1", title: "Report", done: false, projectId: "c1", start: timed.start, end: timed.end, timeZone: TZ };
    const blockItem = toBlockItem(block, categories);
    expect(blockItem).toMatchObject({ start: timed.start, allDay: false, color: "#3b82f6", extendedProps: { block } });
    expect(itemRef(blockItem.id)).toEqual({ kind: "block", id: "b1" });

    const due = toDueItem({ id: "t1", title: "Report", dueDate: "2026-12-24", completedAt: null, projectId: null } as Task & { dueDate: string }, categories);
    expect(due).toMatchObject({ start: "2026-12-24", end: "2026-12-25", allDay: true, editable: false });
    expect(itemRef(due.id)).toEqual({ kind: "due", id: "t1" });
    expect(itemRef("e1")).toEqual({ kind: "event", id: "e1" });
  });

  it("turns the visible range into instants and inclusive dates", () => {
    const range = rangeOf(new Date("2026-12-06T23:00:00Z"), new Date("2026-12-13T23:00:00Z"), TZ);
    expect(range).toEqual({
      startInstant: "2026-12-06T23:00:00Z",
      endInstant: "2026-12-13T23:00:00Z",
      startDate: "2026-12-07",
      endDate: "2026-12-13",
    });
  });

  it("moves a timed event into the all-day row", () => {
    const moved = movedEvent(timed, { start: new Date("2026-12-09T23:00:00Z"), end: null, allDay: true }, TZ);
    expect(moved).toMatchObject({ allDay: true, start: "2026-12-10", end: "2026-12-10" });
  });

  it("gives an all-day event dropped on the grid one hour", () => {
    const allDay = { ...timed, allDay: true, start: "2026-12-10", end: "2026-12-10" };
    const moved = movedEvent(allDay, { start: new Date("2026-12-10T09:00:00Z"), end: null, allDay: false }, TZ);
    expect(moved).toMatchObject({ allDay: false, start: "2026-12-10T09:00:00Z", end: "2026-12-10T10:00:00Z" });
  });
});
