import { describe, expect, it } from "vitest";
import { contrast } from "./color";
import { PALETTES, type ResolvedMode } from "./catalog";
import { buildColorTokens } from "./tokens";

const MODES: ResolvedMode[] = ["light", "dark"];

/** [foreground, background, minimum WCAG ratio] */
const PAIRS: [string, string, number][] = [
  ["ink", "canvas", 7],
  ["ink", "surface", 7],
  ["ink", "surface-alt", 7],
  ["ink", "sidebar", 7],
  ["ink", "primary-soft", 4.5],
  ["ink-muted", "canvas", 4.5],
  ["ink-muted", "surface", 4.5],
  ["ink-muted", "sidebar", 4.5],
  ["on-primary", "primary", 4.5],
  ["brand", "sidebar", 4.5],
  ["brand", "surface", 4.5],
  ["brand", "surface-alt", 4.5],
  ["danger", "surface", 4.5],
  ["danger", "canvas", 4.5],
  ["success", "surface", 3],
  ["inverse-fg", "inverse-bg", 7],
  ["inverse-muted", "inverse-bg", 4.5],
  ["inverse-accent", "inverse-bg", 4.5],
];

describe("theme color tokens", () => {
  for (const palette of PALETTES) {
    for (const mode of MODES) {
      it(`${palette.id} ${mode} meets contrast minimums`, () => {
        const tokens = buildColorTokens(palette, mode);
        for (const [fg, bg, min] of PAIRS) {
          const ratio = contrast(tokens[`--color-${fg}`], tokens[`--color-${bg}`]);
          expect(ratio, `${fg} on ${bg}: ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(min);
        }
      });
    }
  }
});
