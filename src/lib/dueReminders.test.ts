import { describe, expect, it } from "vitest";
import type { CalendarEvent, EventException, EventSeries } from "../data/eventSeries";
import { checkFrom, dueReminders } from "./dueReminders";

const TZ = "Europe/Bratislava"; // UTC+1 in December
const series = (patch: Partial<CalendarEvent>, exceptions: EventException[] = []): EventSeries => ({
  event: {
    id: "e1",
    title: "Call",
    description: "",
    location: "",
    categoryId: null,
    allDay: false,
    start: "2026-12-09T09:00:00Z",
    end: "2026-12-09T10:00:00Z",
    timeZone: TZ,
    rrule: null,
    reminders: [15],
    ...patch,
  },
  exceptions,
});
const due = (s: EventSeries, since: string, now: string) => dueReminders([s], since, now, TZ).map((o) => o.start);

describe("dueReminders", () => {
  it("fires once, when the time comes", () => {
    const s = series({});
    expect(due(s, "2026-12-09T08:44:30Z", "2026-12-09T08:44:45Z")).toEqual([]);
    expect(due(s, "2026-12-09T08:44:45Z", "2026-12-09T08:45:00Z")).toEqual(["2026-12-09T09:00:00Z"]);
    expect(due(s, "2026-12-09T08:45:00Z", "2026-12-09T08:45:15Z")).toEqual([]);
  });

  it("works with fractions of a second", () => {
    expect(due(series({}), "2026-12-09T08:44:59.9Z", "2026-12-09T08:45:00.004Z")).toHaveLength(1);
    expect(due(series({}), "2026-12-09T08:45:00.004Z", "2026-12-09T08:45:15.1Z")).toEqual([]);
  });

  it("supports several reminders and one at the start", () => {
    const s = series({ reminders: [0, 1440] });
    expect(due(s, "2026-12-08T08:59:50Z", "2026-12-08T09:00:05Z")).toHaveLength(1);
    expect(due(s, "2026-12-09T08:59:50Z", "2026-12-09T09:00:05Z")).toHaveLength(1);
  });

  it("shows a missed reminder once, unless the event is over", () => {
    const s = series({ reminders: [15, 60] });
    expect(due(s, "2026-12-08T20:00:00Z", "2026-12-09T09:30:00Z")).toHaveLength(1);
    expect(due(s, "2026-12-08T20:00:00Z", "2026-12-09T10:00:00Z")).toEqual([]);
  });

  it("reminds of all-day events at 09:00 local time", () => {
    const s = series({ allDay: true, start: "2026-12-10", end: "2026-12-11", reminders: [0, 1440] });
    expect(due(s, "2026-12-09T07:59:50Z", "2026-12-09T08:00:00Z")).toEqual(["2026-12-10"]);
    expect(due(s, "2026-12-10T07:59:50Z", "2026-12-10T08:00:00Z")).toEqual(["2026-12-10"]);
    expect(due(s, "2026-12-10T08:00:00Z", "2026-12-11T12:00:00Z")).toEqual([]);
    expect(due(s, "2026-12-09T20:00:00Z", "2026-12-12T08:00:00Z")).toEqual([]);
  });

  it("follows occurrences of a series, with moved and cancelled ones", () => {
    const base = series({ rrule: "FREQ=DAILY" });
    const moved = { ...base.event, start: "2026-12-11T14:00:00Z", end: "2026-12-11T15:00:00Z", reminders: [30] };
    const s = series({ rrule: "FREQ=DAILY" }, [
      { occurrenceDate: "2026-12-10", changed: null },
      { occurrenceDate: "2026-12-11", changed: moved },
    ]);
    expect(due(s, "2026-12-10T08:44:50Z", "2026-12-10T08:45:05Z")).toEqual([]);
    expect(due(s, "2026-12-11T08:44:50Z", "2026-12-11T08:45:05Z")).toEqual([]);
    expect(due(s, "2026-12-11T13:29:50Z", "2026-12-11T13:30:05Z")).toEqual(["2026-12-11T14:00:00Z"]);
    expect(due(s, "2026-12-12T08:44:50Z", "2026-12-12T08:45:05Z")).toEqual(["2026-12-12T09:00:00Z"]);
  });
});

describe("checkFrom", () => {
  const now = "2026-12-09T09:00:00Z";
  it("starts from now on the first run or when the clock moved back", () => {
    expect(checkFrom(null, now)).toBe(now);
    expect(checkFrom("garbage", now)).toBe(now);
    expect(checkFrom("2026-12-09T10:00:00Z", now)).toBe(now);
  });
  it("continues from the last check, at most a week back", () => {
    expect(checkFrom("2026-12-09T08:00:00Z", now)).toBe("2026-12-09T08:00:00Z");
    expect(checkFrom("2026-01-01T08:00:00Z", now)).toBe("2026-12-02T09:00:00Z");
  });
});
