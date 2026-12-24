import { describe, expect, it } from "vitest";
import { toShown, toStored } from "./units";

describe("units", () => {
  it("keeps metric values as they were typed", () => {
    expect(toStored(62.5, "weight", "metric")).toBe(62.5);
    expect(toShown(62.5, "weight", "metric")).toBe(62.5);
    expect(toStored(5.25, "distance", "metric")).toBe(5250);
    expect(toShown(5250, "distance", "metric")).toBe(5.25);
  });

  it("shows imperial values the way they were typed", () => {
    for (const value of [1.25, 45, 100, 101.25, 137.5, 225]) expect(toShown(toStored(value, "weight", "imperial"), "weight", "imperial")).toBe(value);
    for (const value of [0.1, 1, 3.11, 26.22]) expect(toShown(toStored(value, "distance", "imperial"), "distance", "imperial")).toBe(value);
    for (const value of [12.5, 33.1]) expect(toShown(toStored(value, "length", "imperial"), "length", "imperial")).toBe(value);
  });

  it("converts", () => {
    expect(toShown(100, "weight", "imperial")).toBe(220.46);
    expect(toShown(5000, "distance", "imperial")).toBe(3.11);
    expect(toShown(80, "length", "imperial")).toBe(31.5);
  });
});
