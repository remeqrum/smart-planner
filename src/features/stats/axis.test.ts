import { expect, it } from "vitest";
import { ticksAround, ticksFromZero } from "./axis";

it("ticksFromZero", () => {
  expect(ticksFromZero(7, 1)).toEqual([0, 2, 4, 6, 8]);
  expect(ticksFromZero(0, 1)).toEqual([0, 1]);
  expect(ticksFromZero(200, 60)).toEqual([0, 60, 120, 180, 240]);
});

it("ticksAround", () => {
  expect(ticksAround(78.4, 81.2)).toEqual([78, 79, 80, 81, 82]);
  expect(ticksAround(80, 80)).toEqual([76, 78, 80, 82, 84]);
  expect(ticksAround(1500, 1750, true)).toEqual([1440, 1560, 1680, 1800]);
  expect(ticksAround(0.2, 0.5)).toEqual([0.2, 0.3, 0.4, 0.5]);
  for (const [min, max] of [[1, 1.01], [0, 0], [57.5, 102.5], [1500, 1530]]) {
    const ticks = ticksAround(min, max);
    expect(ticks[0]).toBeLessThanOrEqual(min);
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(max);
    expect(ticks.length).toBeGreaterThan(1);
    expect(ticks.length).toBeLessThan(9);
  }
});
