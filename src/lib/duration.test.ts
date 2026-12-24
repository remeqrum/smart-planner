import { describe, expect, it } from "vitest";
import { formatDuration, parseDecimal, parseDuration } from "./duration";

it("formatDuration", () => {
  expect([0, 45, 90, 750, 3900].map(formatDuration)).toEqual(["0:00", "0:45", "1:30", "12:30", "1:05:00"]);
});

describe("parseDuration", () => {
  it("reads what formatDuration writes", () => {
    for (const seconds of [0, 45, 90, 750, 3900]) expect(parseDuration(formatDuration(seconds), 60)).toBe(seconds);
  });

  it("reads plain numbers in seconds or minutes", () => {
    expect(parseDuration("45", 1)).toBe(45);
    expect(parseDuration("25", 60)).toBe(1500);
    expect(parseDuration("2,5", 60)).toBe(150);
  });

  it("tells empty from wrong", () => {
    expect(parseDuration(" ", 1)).toBeNull();
    expect(parseDuration("1:75", 1)).toBeUndefined();
    expect(parseDuration("abc", 1)).toBeUndefined();
    expect(parseDuration("1:", 1)).toBeUndefined();
  });
});

it("parseDecimal", () => {
  expect(parseDecimal("62,5")).toBe(62.5);
  expect(parseDecimal("62.")).toBe(62);
  expect(parseDecimal("")).toBeNull();
  expect(parseDecimal("-5")).toBeUndefined();
  expect(parseDecimal("6x")).toBeUndefined();
});
