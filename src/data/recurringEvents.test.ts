import { beforeEach, describe, expect, it } from "vitest";
import { createSqliteClient } from "../../dev/sqliteClient";
import { addDays, dayBounds, fromInstant, toInstant, todayDate } from "../lib/time";
import { dayLabelsRepository, dayLabelTypesRepository } from "./dayLabelsRepository";
import { setDbClient } from "./db";
import { eventsRepository, type EventInput, type EventOccurrence, type EventRange } from "./eventsRepository";
import { tasksRepository } from "./tasksRepository";

const TZ = "Europe/Bratislava";

beforeEach(() => {
  setDbClient(createSqliteClient());
});

const range = (from: string, to: string): EventRange => ({
  startInstant: dayBounds(from, TZ).start,
  endInstant: dayBounds(to, TZ).end,
  startDate: from,
  endDate: to,
});

const event = (date: string, rrule: string | null, patch: Partial<EventInput> = {}): EventInput => ({
  title: "Standup",
  description: "",
  location: "",
  categoryId: null,
  allDay: false,
  start: toInstant(date, "10:00", TZ),
  end: toInstant(date, "11:00", TZ),
  timeZone: TZ,
  rrule,
  reminders: [],
  ...patch,
});

/** "MM-DD HH:MM title" for each occurrence, as seen in the event's time zone. */
const show = (list: EventOccurrence[]) =>
  list.map((e) => {
    if (e.allDay) return `${e.start.slice(5)} ${e.title}`;
    const { date, time } = fromInstant(e.start, TZ);
    return `${date.slice(5)} ${time} ${e.title}`;
  });

const load = async (from: string, to: string) => show(await eventsRepository.listInRange(range(from, to)));

const WEEK = ["12-28 10:00 Standup", "12-29 10:00 Standup", "12-30 10:00 Standup", "12-31 10:00 Standup"];
const DAILY = "FREQ=DAILY;COUNT=4";

/** The edit the UI sends: the occurrence's fields without the rule. */
async function edit(id: string, date: string, patch: Partial<EventInput>) {
  const { id: _id, occurrenceDate: _date, rrule: _rule, ...fields } = (await eventsRepository.get(id, date))!;
  return { ...fields, ...patch };
}

describe("recurring events", () => {
  it("expands into the range and keeps the wall-clock time across daylight saving", async () => {
    await eventsRepository.create(event("2027-03-26", "FREQ=DAILY"));
    expect(await load("2027-03-27", "2027-03-29")).toEqual(["03-27 10:00 Standup", "03-28 10:00 Standup", "03-29 10:00 Standup"]);
  });

  it("expands multi-day events that started before the range", async () => {
    await eventsRepository.create(event("2026-12-01", "FREQ=WEEKLY;BYDAY=TU", { allDay: true, start: "2026-12-01", end: "2026-12-04" }));
    expect(await load("2026-12-10", "2026-12-11")).toEqual(["12-08 Standup"]);
  });

  it("moves the start to the first date of the rule", async () => {
    await eventsRepository.create(event("2026-12-24", "FREQ=WEEKLY;BYDAY=MO;COUNT=2"));
    expect(await load("2026-12-24", "2027-01-31")).toEqual(["12-28 10:00 Standup", "01-04 10:00 Standup"]);
  });

  it("changes, cancels and restores one occurrence", async () => {
    const { id } = await eventsRepository.create(event("2026-12-28", DAILY));
    const moved = { title: "Moved", start: toInstant("2026-12-29", "15:00", TZ), end: toInstant("2026-12-29", "16:00", TZ) };
    await eventsRepository.updateOccurrence(id, "2026-12-29", await edit(id, "2026-12-29", moved), "this");
    expect(await load("2026-12-28", "2026-12-31")).toEqual([WEEK[0], "12-29 15:00 Moved", WEEK[2], WEEK[3]]);
    const undo = await eventsRepository.removeOccurrence(id, "2026-12-29", "this");
    expect(await load("2026-12-28", "2026-12-31")).toEqual([WEEK[0], WEEK[2], WEEK[3]]);
    await undo();
    expect(await load("2026-12-28", "2026-12-31")).toEqual([WEEK[0], "12-29 15:00 Moved", WEEK[2], WEEK[3]]);
  });

  it("shows an occurrence moved into the range from outside", async () => {
    const { id } = await eventsRepository.create(event("2026-12-28", DAILY));
    const far = { start: toInstant("2027-02-10", "10:00", TZ), end: toInstant("2027-02-10", "11:00", TZ) };
    await eventsRepository.updateOccurrence(id, "2026-12-29", await edit(id, "2026-12-29", far), "this");
    expect(await load("2027-02-09", "2027-02-11")).toEqual(["02-10 10:00 Standup"]);
  });

  it("splits the series for this and following", async () => {
    const { id } = await eventsRepository.create(event("2026-12-28", DAILY));
    await eventsRepository.removeOccurrence(id, "2026-12-31", "this");
    await eventsRepository.updateOccurrence(id, "2026-12-30", await edit(id, "2026-12-30", { title: "New" }), "following");
    // The remaining count and the cancelled 31st both carry over.
    expect(await load("2026-12-28", "2027-01-31")).toEqual([WEEK[0], WEEK[1], "12-30 10:00 New"]);
  });

  it("edits the whole series from a later occurrence", async () => {
    const { id } = await eventsRepository.create(event("2026-12-28", "FREQ=WEEKLY;BYDAY=MO;COUNT=3"));
    await eventsRepository.removeOccurrence(id, "2027-01-11", "this");
    const tuesday = { title: "Tue", start: toInstant("2027-01-05", "09:00", TZ), end: toInstant("2027-01-05", "09:30", TZ) };
    await eventsRepository.updateOccurrence(id, "2027-01-04", await edit(id, "2027-01-04", tuesday), "all");
    expect(await load("2026-12-20", "2027-02-28")).toEqual(["12-29 09:00 Tue", "01-05 09:00 Tue"]);
  });

  it("applies a new rule and can stop repeating", async () => {
    const { id } = await eventsRepository.create(event("2026-12-28", DAILY));
    await eventsRepository.updateOccurrence(id, "2026-12-29", { ...(await edit(id, "2026-12-29", {})), rrule: "FREQ=DAILY;INTERVAL=2;COUNT=2" }, "all");
    expect(await load("2026-12-20", "2027-01-31")).toEqual([WEEK[0], WEEK[2]]);
    await eventsRepository.updateOccurrence(id, "2026-12-30", { ...(await edit(id, "2026-12-30", {})), rrule: null }, "all");
    expect(await load("2026-12-20", "2027-01-31")).toEqual([WEEK[2]]);
  });

  it("deletes the following occurrences and undoes it", async () => {
    const { id } = await eventsRepository.create(event("2026-12-28", DAILY));
    await eventsRepository.updateOccurrence(id, "2026-12-31", await edit(id, "2026-12-31", { title: "Last" }), "this");
    const undo = await eventsRepository.removeOccurrence(id, "2026-12-30", "following");
    expect(await load("2026-12-20", "2027-01-31")).toEqual([WEEK[0], WEEK[1]]);
    await undo();
    expect(await load("2026-12-20", "2027-01-31")).toEqual([WEEK[0], WEEK[1], WEEK[2], "12-31 10:00 Last"]);
  });

  it("deletes the whole series from its first occurrence", async () => {
    const { id } = await eventsRepository.create(event("2026-12-28", DAILY));
    const undo = await eventsRepository.removeOccurrence(id, "2026-12-28", "following");
    expect(await load("2026-12-20", "2027-01-31")).toEqual([]);
    await undo();
    expect(await load("2026-12-20", "2027-01-31")).toEqual(WEEK);
  });

  it("is found once by search, as the next occurrence", async () => {
    const start = addDays(todayDate(), -10);
    await eventsRepository.create(event(start, "FREQ=DAILY"));
    const found = await eventsRepository.search("standup");
    expect(found.map((e) => e.occurrenceDate)).toEqual([todayDate()]);
  });
});

describe("repeating tasks", () => {
  const today = todayDate();
  const input = {
    title: "Water plants",
    description: "",
    projectId: null,
    priority: 1 as const,
    dueDate: today,
    dueAt: toInstant(today, "18:00", TZ),
    timeZone: TZ,
    rrule: "FREQ=DAILY;COUNT=2",
  };

  it("creates the next task with its checklist and stops at the end", async () => {
    const first = await tasksRepository.create(input);
    const item = await tasksRepository.addChecklistItem(first.id, "Kitchen");
    await tasksRepository.updateChecklistItem(item.id, { done: true });
    const tomorrow = addDays(today, 1);
    expect(await tasksRepository.setCompleted(first.id, true)).toEqual({ nextDueDate: tomorrow });
    const next = (await tasksRepository.list()).find((t) => t.completedAt === null)!;
    expect(next).toMatchObject({ title: "Water plants", dueDate: tomorrow, dueAt: toInstant(tomorrow, "18:00", TZ), checklistTotal: 1, checklistDone: 0 });
    expect(await tasksRepository.setCompleted(next.id, true)).toEqual({ nextDueDate: null });
  });

  it("reopening removes the task it created", async () => {
    const first = await tasksRepository.create(input);
    await tasksRepository.setCompleted(first.id, true);
    await tasksRepository.setCompleted(first.id, false);
    expect((await tasksRepository.list()).map((t) => t.id)).toEqual([first.id]);
    await tasksRepository.setCompleted(first.id, true);
    expect(await tasksRepository.list()).toHaveLength(2);
  });
});

describe("dayLabelsRepository", () => {
  it("lists labels touching the range and hides deleted types", async () => {
    const type = await dayLabelTypesRepository.create({ name: "Vacation", color: "#10b981" });
    const id = await dayLabelsRepository.create({ typeId: type.id, startDate: "2026-12-28", endDate: "2027-01-03" });
    expect(await dayLabelsRepository.listInRange("2027-01-03", "2027-01-31")).toEqual([
      { id, typeId: type.id, name: "Vacation", color: "#10b981", startDate: "2026-12-28", endDate: "2027-01-03" },
    ]);
    expect(await dayLabelsRepository.listInRange("2027-01-04", "2027-01-31")).toEqual([]);
    await dayLabelsRepository.remove(id);
    expect(await dayLabelsRepository.listInRange("2026-12-01", "2027-01-31")).toEqual([]);
    await dayLabelsRepository.restore(id);
    await dayLabelTypesRepository.remove(type.id);
    expect(await dayLabelsRepository.listInRange("2026-12-01", "2027-01-31")).toEqual([]);
  });
});
