import { expect, it } from "vitest";
import { fitInside } from "./photo";

it("fits the long side and keeps the proportions", () => {
  expect(fitInside(4000, 3000)).toEqual({ width: 2000, height: 1500 });
  expect(fitInside(3024, 4032)).toEqual({ width: 1500, height: 2000 });
  expect(fitInside(800, 600)).toEqual({ width: 800, height: 600 });
  expect(fitInside(10_000, 2)).toEqual({ width: 2000, height: 1 });
});
