import { adjustLightness, contrast, mix, oklchToHex } from "./color";
import type { Palette, ResolvedMode } from "./catalog";

/** Color tokens, keyed by CSS custom property name (see styles/index.css). */
export type ColorTokens = Record<`--color-${string}`, string>;

const DARK_TEXT = "#1c1712";
const WHITE = "#ffffff";

const STATUS: Record<ResolvedMode, { success: string; danger: string; info: string }> = {
  light: { success: "#15803d", danger: "#b91c1c", info: "#1d4ed8" },
  dark: { success: "#4ade80", danger: "#f87171", info: "#60a5fa" },
};

/** Pairs of chart series, picked to be told apart with any color vision on both surfaces. */
const CHART: Record<ResolvedMode, Record<"tasks" | "late" | "events" | "blocks", string>> = {
  light: { tasks: "#6a4ce2", late: "#f47230", events: "#257de0", blocks: "#00b894" },
  dark: { tasks: "#9887ef", late: "#e76624", events: "#338ced", blocks: "#00a888" },
};

/** Text color (white or near-black) with the best contrast on `bg`. */
export function readableOn(bg: string): string {
  return contrast(WHITE, bg) >= contrast(DARK_TEXT, bg) ? WHITE : DARK_TEXT;
}

const cache = new Map<string, ColorTokens>();

export function buildColorTokens(palette: Palette, mode: ResolvedMode): ColorTokens {
  const key = `${palette.id}:${mode}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const h = palette.hue;
  const t = palette.tint;
  const tone = (l: number, c: number) => oklchToHex({ l, c, h });

  const neutrals =
    mode === "light"
      ? {
          canvas: tone(0.975, t),
          sidebar: tone(0.987, t * 0.6),
          surface: WHITE,
          "surface-alt": tone(0.962, t * 1.3),
          line: tone(0.915, t * 2.2),
          "line-soft": tone(0.945, t * 1.4),
          "clay-shadow": tone(0.875, t * 2.8),
          "clay-highlight": tone(0.97, t * 1.2),
          ink: tone(0.255, Math.min(0.02, t)),
          "ink-muted": tone(0.47, Math.min(0.03, t * 1.2)),
          "inverse-bg": tone(0.235, Math.min(0.02, t)),
          "inverse-fg": tone(0.96, t * 0.4),
          "inverse-muted": tone(0.78, t * 0.6),
        }
      : {
          canvas: tone(0.2, t * 0.5),
          sidebar: tone(0.175, t * 0.5),
          surface: tone(0.25, t * 0.55),
          "surface-alt": tone(0.29, t * 0.6),
          line: tone(0.36, t * 0.8),
          "line-soft": tone(0.31, t * 0.6),
          "clay-shadow": tone(0.135, t * 0.4),
          "clay-highlight": tone(0.28, t * 0.6),
          ink: tone(0.95, Math.min(0.012, t * 0.5)),
          "ink-muted": tone(0.77, Math.min(0.025, t * 0.8)),
          "inverse-bg": tone(0.13, t * 0.4),
          "inverse-fg": tone(0.95, t * 0.4),
          "inverse-muted": tone(0.76, t * 0.6),
        };

  const primary = palette.primary[mode];
  const tokens: ColorTokens = {};
  for (const [name, value] of Object.entries(neutrals)) tokens[`--color-${name}`] = value;

  tokens["--color-primary"] = primary;
  tokens["--color-primary-hover"] = adjustLightness(primary, mode === "light" ? 0.04 : 0.05);
  tokens["--color-primary-edge"] = adjustLightness(primary, -0.08);
  tokens["--color-primary-shadow"] = adjustLightness(primary, mode === "light" ? -0.16 : -0.35);
  tokens["--color-on-primary"] = readableOn(primary);
  tokens["--color-primary-soft"] = mix(primary, neutrals.surface, mode === "light" ? 0.16 : 0.24);
  tokens["--color-brand"] = palette.brand[mode];
  tokens["--color-inverse-accent"] = palette.primary.dark;
  tokens["--color-success"] = STATUS[mode].success;
  tokens["--color-danger"] = STATUS[mode].danger;
  tokens["--color-info"] = STATUS[mode].info;

  for (const [name, value] of Object.entries(CHART[mode])) tokens[`--color-chart-${name}`] = value;

  cache.set(key, tokens);
  return tokens;
}
