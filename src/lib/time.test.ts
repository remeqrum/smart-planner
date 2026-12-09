import { describe, expect, it } from "vitest";
import { addDays, dateOf, dayBounds, daysBetween, fromInstant, minutesBetween, toInstant } from "./time";

describe("time helpers", () => {
  it("converts local time to a UTC instant and back", () => {
    const instant = toInstant("2026-07-01", "09:30", "Europe/Bratislava");
    expect(instant).toBe("2026-07-01T07:30:00Z");
    expect(fromInstant(instant, "Europe/Bratislava")).toEqual({ date: "2026-07-01", time: "09:30" });
    expect(fromInstant(instant, "America/New_York")).toEqual({ date: "2026-07-01", time: "03:30" });
  });

  it("handles winter time", () => {
    expect(toInstant("2026-12-09", "09:30", "Europe/Bratislava")).toBe("2026-12-09T08:30:00Z");
  });

  it("adds and counts days across month ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
  });

  it("computes day bounds in a zone", () => {
    expect(dayBounds("2026-12-09", "Europe/Bratislava")).toEqual({
      start: "2026-12-08T23:00:00Z",
      end: "2026-12-09T23:00:00Z",
    });
  });

  it("measures minutes between instants", () => {
    expect(minutesBetween("2026-12-09T08:00:00Z", "2026-12-09T09:30:00Z")).toBe(90);
  });

  it("gets the local date of a JS Date", () => {
    expect(dateOf(new Date("2026-12-08T23:30:00Z"), "Europe/Bratislava")).toBe("2026-12-09");
  });
});
