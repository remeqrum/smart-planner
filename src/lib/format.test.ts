import { describe, expect, it } from "vitest";
import { formatDate, formatDateString, formatPercent, formatTime } from "./format";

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

describe("formatPercent", () => {
  it("rounds and follows the language", () => {
    expect(formatPercent(0.824, "en")).toBe("82%");
    expect(formatPercent(0.824, "ru")).toBe("82\u00a0%");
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

describe("formatDateString", () => {
  it("formats a stored date without time zone shifts", () => {
    expect(formatDateString("2026-12-31", "DD.MM.YYYY")).toBe("31.12.2026");
    expect(formatDateString("2026-01-01", "MM/DD/YYYY")).toBe("01/01/2026");
  });
});
