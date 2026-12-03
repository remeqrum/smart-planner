import { describe, expect, it } from "vitest";
import { formatDate, formatTime } from "./format";

describe("formatDate", () => {
  const date = new Date(2026, 6, 5); // 5 July 2026

  it("uses DD.MM.YYYY", () => {
    expect(formatDate(date, "DD.MM.YYYY")).toBe("05.07.2026");
  });

  it("uses YYYY-MM-DD", () => {
    expect(formatDate(date, "YYYY-MM-DD")).toBe("2026-07-05");
  });

  it("uses MM/DD/YYYY", () => {
    expect(formatDate(date, "MM/DD/YYYY")).toBe("07/05/2026");
  });
});

describe("formatTime", () => {
  it("formats 24h", () => {
    expect(formatTime(new Date(2026, 0, 1, 9, 5), "24h")).toBe("09:05");
    expect(formatTime(new Date(2026, 0, 1, 23, 59), "24h")).toBe("23:59");
  });

  it("formats 12h", () => {
    expect(formatTime(new Date(2026, 0, 1, 0, 15), "12h")).toBe("12:15 AM");
    expect(formatTime(new Date(2026, 0, 1, 12, 0), "12h")).toBe("12:00 PM");
    expect(formatTime(new Date(2026, 0, 1, 15, 30), "12h")).toBe("3:30 PM");
  });
});
