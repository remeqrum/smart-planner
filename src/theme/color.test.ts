import { describe, expect, it } from "vitest";
import { contrast, hexToOklch, mix, oklchToHex } from "./color";

describe("color", () => {
  it("round-trips hex through OKLCH", () => {
    for (const hex of ["#f59e0b", "#0f766e", "#2b2118", "#ffffff", "#000000", "#7c3aed"]) {
      expect(oklchToHex(hexToOklch(hex))).toBe(hex);
    }
  });

  it("computes WCAG contrast", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrast("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    expect(contrast("#767676", "#ffffff")).toBeCloseTo(4.54, 1);
  });

  it("clamps out-of-gamut colors to a valid hex", () => {
    expect(oklchToHex({ l: 0.7, c: 0.5, h: 150 })).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("mixes colors", () => {
    expect(mix("#ff0000", "#0000ff", 1)).toBe("#ff0000");
    expect(mix("#ff0000", "#0000ff", 0)).toBe("#0000ff");
  });
});
