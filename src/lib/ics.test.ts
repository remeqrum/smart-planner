import { describe, expect, it } from "vitest";
import type { CalendarEvent, EventException } from "../data/eventSeries";
import { eventsToIcs } from "./ics";

const TZ = "Europe/Bratislava";
const NOW = "2026-07-08T10:00:00Z";
const base: CalendarEvent = {
  id: "e1",
  title: "Планёрка; отчёт, план",
  description: "",
  location: "",
  categoryId: null,
  allDay: false,
  start: "2026-07-06T07:00:00Z",
  end: "2026-07-06T08:00:00Z",
  timeZone: TZ,
  rrule: null,
  reminders: [],
};
const write = (event: Partial<CalendarEvent>, exceptions: EventException[] = []) => eventsToIcs([{ event: { ...base, ...event }, exceptions }], new Map([["c", "Работа"]]), NOW);
/** Unfolded lines. */
const lines = (ics: string) => ics.replaceAll("\r\n ", "").split("\r\n");

describe("iCalendar export", () => {
  it("writes a single event in UTC and escapes text", () => {
    const ics = lines(write({ categoryId: "c", location: "Кафе\nу дома", reminders: [15] }));
    expect(ics).toEqual(
      expect.arrayContaining(["DTSTART:20260706T070000Z", "DTEND:20260706T080000Z", "SUMMARY:Планёрка\\; отчёт\\, план", "LOCATION:Кафе\\nу дома", "CATEGORIES:Работа", "TRIGGER:-PT15M", "DTSTAMP:20260708T100000Z"]),
    );
    expect(ics).not.toContain("BEGIN:VTIMEZONE");
  });

  it("ends an all-day event on the next day and reminds at nine", () => {
    const ics = lines(write({ allDay: true, start: "2026-07-20", end: "2026-07-27", reminders: [0, 1440] }));
    expect(ics).toEqual(expect.arrayContaining(["DTSTART;VALUE=DATE:20260720", "DTEND;VALUE=DATE:20260728", "TRIGGER:PT540M", "TRIGGER:-PT900M"]));
  });

  it("keeps local time, the end and the exceptions of a series", () => {
    const moved = { ...base, title: "Позже", start: "2026-07-13T09:00:00Z", end: "2026-07-13T10:00:00Z" };
    const ics = lines(
      write({ rrule: "FREQ=WEEKLY;BYDAY=MO;UNTIL=20260901" }, [
        { occurrenceDate: "2026-07-20", changed: null },
        { occurrenceDate: "2026-07-13", changed: moved },
      ]),
    );
    expect(ics).toEqual(
      expect.arrayContaining([
        `DTSTART;TZID=${TZ}:20260706T090000`,
        "RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20260901T215959Z",
        `EXDATE;TZID=${TZ}:20260720T090000`,
        `RECURRENCE-ID;TZID=${TZ}:20260713T090000`,
        "DTSTART:20260713T090000Z",
        "SUMMARY:Позже",
      ]),
    );
    expect(ics.filter((l) => l === "UID:e1@smart-planner")).toHaveLength(2);
  });

  it("starts a series on the first date of its rule", () => {
    // 6 July 2026 is a Monday.
    expect(lines(write({ rrule: "FREQ=WEEKLY;BYDAY=WE" }))).toContain(`DTSTART;TZID=${TZ}:20260708T090000`);
  });

  it("describes the clock changes of the zone", () => {
    const ics = write({ rrule: "FREQ=DAILY" });
    expect(ics).toContain("BEGIN:DAYLIGHT\r\nDTSTART:20280326T020000\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU\r\nTZOFFSETFROM:+0100\r\nTZOFFSETTO:+0200\r\nEND:DAYLIGHT");
    expect(ics).toContain("BEGIN:STANDARD\r\nDTSTART:20271031T030000\r\nRRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU\r\nTZOFFSETFROM:+0200\r\nTZOFFSETTO:+0100\r\nEND:STANDARD");
    expect(write({ rrule: "FREQ=DAILY", timeZone: "Asia/Tashkent" })).toContain("TZOFFSETFROM:+0500\r\nTZOFFSETTO:+0500");
  });

  it("does not repeat clock changes that a zone has given up", () => {
    const ics = write({ rrule: "FREQ=WEEKLY", timeZone: "America/Mexico_City", start: "2023-07-06T15:00:00Z", end: "2023-07-06T16:00:00Z" });
    expect(ics).toContain("BEGIN:STANDARD\r\nDTSTART:20221030T020000\r\nTZOFFSETFROM:-0500");
    expect(ics).not.toContain("FREQ=YEARLY");
  });

  it("folds long lines at 75 bytes", () => {
    const ics = write({ title: "Очень длинное название ".repeat(10).trim() });
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(lines(ics)).toContain(`SUMMARY:${"Очень длинное название ".repeat(10).trim()}`);
  });
});
