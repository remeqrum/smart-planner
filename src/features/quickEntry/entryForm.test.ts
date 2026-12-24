import { describe, expect, it } from "vitest";
import { parsePhrase } from "../../lib/quickEntry/parsePhrase";
import { eventFromForm, validateEventForm } from "../calendar/eventForm";
import { taskInputFromForm } from "../tasks/taskForm";
import { completeEntry, entryFromPhrase, newItemId, toEventForm, toTaskForm } from "./entryForm";

const TODAY = "2026-07-08";
const TZ = "Europe/Bratislava";
const item = (id: string, name: string) => ({ id, name, color: "#ef4444" });
const lists = { categories: [item("c1", "Спорт")], projects: [item("p1", "Дом")], tags: [item("t1", "Ёлка")] };
const read = (text: string) => entryFromPhrase(parsePhrase(text, { today: TODAY, now: "10:00" }), lists, TODAY);

describe("quick entry form", () => {
  it("links existing projects and tags and keeps new names", () => {
    const form = read("купить гирлянду @дом #елка #праздник !1");
    expect(form).toMatchObject({ kind: "task", projectId: "p1", tagIds: ["t1", newItemId("праздник")], priority: 3 });
  });

  it("gives an event the category named like its tag", () => {
    expect(read("бег завтра в 7 #спорт")).toMatchObject({ kind: "event", categoryId: "c1" });
  });

  it("saves an event with its time in UTC", () => {
    const input = eventFromForm(toEventForm(read("созвон завтра в 15")), TZ);
    expect(input).toMatchObject({ title: "Созвон", allDay: false, start: "2026-07-09T13:00:00Z", end: "2026-07-09T14:00:00Z", rrule: null });
  });

  it("saves a repeating task", () => {
    const input = taskInputFromForm(toTaskForm(read("оплатить квартиру каждое 5 число"), null, []), TZ);
    expect(input).toMatchObject({ title: "Оплатить квартиру", dueDate: "2026-08-05", dueAt: null, rrule: "FREQ=MONTHLY;BYMONTHDAY=5" });
  });

  it("turns a task without a date into an event today", () => {
    const form = completeEntry({ ...read("купить молоко"), kind: "event" }, TODAY);
    expect(form).toMatchObject({ date: TODAY, endDate: TODAY, time: "" });
    expect(validateEventForm(toEventForm(form), TZ)).toBeNull();
  });

  it("ends an event an hour later when only the start is known", () => {
    expect(completeEntry({ ...read("кино завтра"), kind: "event", time: "23:30", endTime: "" }, TODAY)).toMatchObject({ endDate: "2026-07-10", endTime: "00:30" });
  });
});
