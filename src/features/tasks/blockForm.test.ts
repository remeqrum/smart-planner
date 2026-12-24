import { describe, expect, it } from "vitest";
import { blockFormFrom, blockTimes, isValidBlock, withStart } from "./blockForm";

const TZ = "Europe/Bratislava";

describe("block form", () => {
  it("goes to instants and back", () => {
    const form = { date: "2026-12-24", start: "10:00", end: "11:30" };
    const times = blockTimes(form, TZ);
    expect(times).toEqual({ start: "2026-12-24T09:00:00Z", end: "2026-12-24T10:30:00Z", timeZone: TZ });
    expect(blockFormFrom(times, TZ)).toEqual(form);
  });

  it("ends on the next day when the end is before the start", () => {
    const form = { date: "2026-12-24", start: "23:00", end: "00:30" };
    expect(blockTimes(form, TZ).end).toBe("2026-12-24T23:30:00Z");
    expect(blockFormFrom(blockTimes(form, TZ), TZ)).toEqual(form);
  });

  it("keeps the length when the start moves", () => {
    const form = { date: "2026-12-24", start: "10:00", end: "11:30" };
    expect(withStart(form, "14:15", TZ)).toEqual({ ...form, start: "14:15", end: "15:45" });
    expect(withStart(form, "23:00", TZ)).toEqual({ ...form, start: "23:00", end: "00:30" });
  });

  it("needs a date and two different times", () => {
    expect(isValidBlock({ date: "", start: "10:00", end: "11:00" })).toBe(false);
    expect(isValidBlock({ date: "2026-12-24", start: "10:00", end: "10:00" })).toBe(false);
    expect(isValidBlock({ date: "2026-12-24", start: "10:00", end: "09:00" })).toBe(true);
  });
});
