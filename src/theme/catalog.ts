/**
 * Theme catalog. A theme is: style (shape, fonts, borders, shadows)
 * + palette (colors) + color mode (light, dark or follow the system).
 * Styles are implemented in styles/index.css under [data-style="..."].
 */

export type ThemeStyleId = "sheet" | "flat" | "clay" | "bold";
export type PaletteId = "ink" | "amber" | "teal" | "tangerine" | "violet" | "rose" | "ocean" | "forest";
export type ColorMode = "light" | "dark" | "system";
export type ResolvedMode = "light" | "dark";

export interface Palette {
  id: PaletteId;
  /** Hue (OKLCH degrees) used to tint backgrounds, lines and text. */
  hue: number;
  /** How strongly neutrals are tinted, OKLCH chroma. */
  tint: number;
  /** Main accent (buttons, selection) per mode. */
  primary: Record<ResolvedMode, string>;
  /** Accent for text such as the app name, per mode. */
  brand: Record<ResolvedMode, string>;
}

export const THEME_STYLES: readonly ThemeStyleId[] = ["sheet", "clay", "flat", "bold"];

export const PALETTES: readonly Palette[] = [
  {
    id: "ink",
    hue: 0,
    tint: 0,
    primary: { light: "#161616", dark: "#f2f2f2" },
    brand: { light: "#161616", dark: "#f2f2f2" },
  },
  {
    id: "amber",
    hue: 75,
    tint: 0.03,
    primary: { light: "#f59e0b", dark: "#fbbf24" },
    brand: { light: "#c2410c", dark: "#fdba74" },
  },
  {
    id: "teal",
    hue: 185,
    tint: 0.022,
    primary: { light: "#0f766e", dark: "#2dd4bf" },
    brand: { light: "#0f766e", dark: "#5eead4" },
  },
  {
    id: "tangerine",
    hue: 55,
    tint: 0.012,
    primary: { light: "#ff6b1a", dark: "#ff8a47" },
    brand: { light: "#c2410c", dark: "#fdba74" },
  },
  {
    id: "violet",
    hue: 295,
    tint: 0.025,
    primary: { light: "#7c3aed", dark: "#a78bfa" },
    brand: { light: "#6d28d9", dark: "#c4b5fd" },
  },
  {
    id: "rose",
    hue: 5,
    tint: 0.022,
    primary: { light: "#e11d48", dark: "#fb7185" },
    brand: { light: "#be123c", dark: "#fda4af" },
  },
  {
    id: "ocean",
    hue: 245,
    tint: 0.025,
    primary: { light: "#2563eb", dark: "#60a5fa" },
    brand: { light: "#1d4ed8", dark: "#93c5fd" },
  },
  {
    id: "forest",
    hue: 150,
    tint: 0.022,
    primary: { light: "#15803d", dark: "#4ade80" },
    brand: { light: "#166534", dark: "#86efac" },
  },
];

export const COLOR_MODES: readonly ColorMode[] = ["light", "dark", "system"];

export const PALETTE_IDS: readonly PaletteId[] = PALETTES.map((p) => p.id);

/** Palette each style was designed with; offered as the default for that style. */
export const STYLE_DEFAULT_PALETTE: Record<ThemeStyleId, PaletteId> = {
  sheet: "ink",
  clay: "amber",
  flat: "teal",
  bold: "tangerine",
};

/** Styles with the sections in a bar at the top and the day as a calendar sheet. The others have a sidebar and cards. */
export function hasTopBar(style: ThemeStyleId): boolean {
  return style === "sheet";
}

export function getPalette(id: PaletteId): Palette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0];
}
