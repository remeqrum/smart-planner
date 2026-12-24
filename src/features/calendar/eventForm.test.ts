import { describe, expect, it } from "vitest";
import { eventFromForm, formFromDraft, formFromEvent, moveStart, validateEventForm } from "./eventForm";

const TZ = "Europe/Bratislava";

describe("event form", () => {
  it("round-trips a timed event through local fields", () => {
    const input = {
      title: "Dentist",
      description: "",
      location: "",
      categoryId: null,
      allDay: false,
      start: "2026-12-09T08:30:00Z",
      end: "2026-12-09T09:15:00Z",
      timeZone: TZ,
      rrule: "FREQ=WEEKLY;BYDAY=WE;COUNT=4",
      reminders: [15],
    };
    const form = formFromEvent(input, TZ);
    expect(form).toMatchObject({ startDate: "2026-12-09", startTime: "09:30", endTime: "10:15" });
    expect(eventFromForm(form, TZ)).toEqual(input);
  });

  it("builds an all-day draft with an inclusive end", () => {
    const form = formFromDraft({ allDay: true, start: "2026-12-24", end: "2026-12-26" }, TZ);
    expect(form).toMatchObject({ allDay: true, startDate: "2026-12-24", endDate: "2026-12-26" });
    expect(eventFromForm({ ...form, title: "Holidays" }, TZ)).toMatchObject({ allDay: true, start: "2026-12-24", end: "2026-12-26" });
  });

  it("defaults timed drafts to one hour", () => {
    const form = formFromDraft({ start: "2026-12-09T13:00:00Z" }, TZ);
    expect(form).toMatchObject({ startTime: "14:00", endTime: "15:00" });
  });

  it("validates title and order", () => {
    const form = formFromDraft({ start: "2026-12-09T13:00:00Z" }, TZ);
    expect(validateEventForm(form, TZ)).toBe("titleRequired");
    expect(validateEventForm({ ...form, title: "x", endTime: "13:00" }, TZ)).toBe("endBeforeStart");
    expect(validateEventForm({ ...form, title: "x" }, TZ)).toBeNull();
  });

  it("keeps the duration when the start moves", () => {
    const form = formFromDraft({ start: "2026-12-09T22:00:00Z", end: "2026-12-09T23:30:00Z" }, TZ);
    expect(moveStart(form, "2026-12-10", "23:30", TZ)).toMatchObject({ endDate: "2026-12-11", endTime: "01:00" });
    const allDay = formFromDraft({ allDay: true, start: "2026-12-01", end: "2026-12-03" }, TZ);
    expect(moveStart(allDay, "2026-12-30", "", TZ)).toMatchObject({ endDate: "2027-01-01" });
  });
});
