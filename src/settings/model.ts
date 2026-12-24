import { COLOR_MODES, PALETTE_IDS, THEME_STYLES, type ColorMode, type PaletteId, type ThemeStyleId } from "../theme/catalog";
import { UNIT_SYSTEMS, type UnitSystem } from "../lib/units";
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
  /** A copy of all data once a day. The folder is kept in src-tauri/src/auto_backup.rs. */
  autoBackup: boolean;
  /** kg, km, cm or lb, mi, in. Values are always stored in metric units. */
  units: UnitSystem;
  /** What is added after a plan was completed: kilograms, repetitions, percent of time or distance. */
  progressionWeight: number;
  progressionReps: number;
  progressionPercent: number;
  /** Days without training after which a muscle group is highlighted. */
  muscleIdleDays: number;
  /** ml, what the three quick buttons add. */
  waterAmounts: readonly number[];
}

export const LANGUAGES: readonly Language[] = ["ru", "en"];
export const WEEK_STARTS: readonly WeekStart[] = [1, 0];
export const TIME_FORMATS: readonly TimeFormat[] = ["24h", "12h"];
export const DATE_FORMATS: readonly DateFormat[] = ["DD.MM.YYYY", "YYYY-MM-DD", "MM/DD/YYYY"];

function pick<T>(allowed: readonly T[], value: unknown, fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function inRange(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === "number" && value >= min && value <= max ? value : fallback;
}

/** ml */
export const WATER_LIMITS = [10, 5000] as const;
/** The quick buttons, always three of them. */
export const WATER_BUTTONS = 3;

function waterAmounts(value: unknown, fallback: readonly number[]): readonly number[] {
  if (!Array.isArray(value) || value.length !== WATER_BUTTONS) return fallback;
  return value.map((v, i) => inRange(v, ...WATER_LIMITS, fallback[i]));
}

/** Allowed values of the numbers, also for the fields in Settings. */
export const NUMBER_LIMITS = {
  progressionWeight: [0.1, 50],
  progressionReps: [1, 20],
  progressionPercent: [1, 50],
  muscleIdleDays: [2, 60],
} as const satisfies Partial<Record<keyof AppSettings, readonly [number, number]>>;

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
    autoBackup: pick([true, false], stored.autoBackup, defaults.autoBackup),
    units: pick(UNIT_SYSTEMS, stored.units, defaults.units),
    progressionWeight: inRange(stored.progressionWeight, ...NUMBER_LIMITS.progressionWeight, defaults.progressionWeight),
    progressionReps: inRange(stored.progressionReps, ...NUMBER_LIMITS.progressionReps, defaults.progressionReps),
    progressionPercent: inRange(stored.progressionPercent, ...NUMBER_LIMITS.progressionPercent, defaults.progressionPercent),
    muscleIdleDays: inRange(stored.muscleIdleDays, ...NUMBER_LIMITS.muscleIdleDays, defaults.muscleIdleDays),
    waterAmounts: waterAmounts(stored.waterAmounts, defaults.waterAmounts),
  };
}
