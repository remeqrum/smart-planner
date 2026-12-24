import { COLOR_MODES, PALETTE_IDS, THEME_STYLES, type ColorMode, type PaletteId, type ThemeStyleId } from "../theme/catalog";
import { systemDefaults } from "./systemDefaults";

export type Language = "ru" | "en";
export type WeekStart = 1 | 0; // 1 = Monday, 0 = Sunday
export type TimeFormat = "24h" | "12h";
export type DateFormat = "DD.MM.YYYY" | "YYYY-MM-DD" | "MM/DD/YYYY";

export interface AppSettings {
  language: Language;
  weekStart: WeekStart;
  timeFormat: TimeFormat;
  dateFormat: DateFormat;
  themeStyle: ThemeStyleId;
  themePalette: PaletteId;
  colorMode: ColorMode;
  /** Closing the window keeps the app in the tray, so reminders still arrive. */
  closeToTray: boolean;
}

export const LANGUAGES: readonly Language[] = ["ru", "en"];
export const WEEK_STARTS: readonly WeekStart[] = [1, 0];
export const TIME_FORMATS: readonly TimeFormat[] = ["24h", "12h"];
export const DATE_FORMATS: readonly DateFormat[] = ["DD.MM.YYYY", "YYYY-MM-DD", "MM/DD/YYYY"];

function pick<T>(allowed: readonly T[], value: unknown, fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/**
 * Builds settings from stored values. Anything missing or invalid falls back
 * to `defaults`, which come from the system locale unless given.
 */
export function settingsFromStored(
  stored: Record<string, unknown>,
  defaults: AppSettings = systemDefaults(),
): AppSettings {
  return {
    language: pick(LANGUAGES, stored.language, defaults.language),
    weekStart: pick(WEEK_STARTS, stored.weekStart, defaults.weekStart),
    timeFormat: pick(TIME_FORMATS, stored.timeFormat, defaults.timeFormat),
    dateFormat: pick(DATE_FORMATS, stored.dateFormat, defaults.dateFormat),
    themeStyle: pick(THEME_STYLES, stored.themeStyle, defaults.themeStyle),
    themePalette: pick(PALETTE_IDS, stored.themePalette, defaults.themePalette),
    colorMode: pick(COLOR_MODES, stored.colorMode, defaults.colorMode),
    closeToTray: pick([true, false], stored.closeToTray, defaults.closeToTray),
  };
}
