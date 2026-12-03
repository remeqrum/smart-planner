export type Language = "ru" | "en";
export type WeekStart = 1 | 0; // 1 = Monday, 0 = Sunday
export type TimeFormat = "24h" | "12h";
export type DateFormat = "DD.MM.YYYY" | "YYYY-MM-DD" | "MM/DD/YYYY";

export interface AppSettings {
  language: Language;
  weekStart: WeekStart;
  timeFormat: TimeFormat;
  dateFormat: DateFormat;
}

export const DEFAULT_SETTINGS: AppSettings = {
  language: "ru",
  weekStart: 1,
  timeFormat: "24h",
  dateFormat: "DD.MM.YYYY",
};

export const LANGUAGES: readonly Language[] = ["ru", "en"];
export const WEEK_STARTS: readonly WeekStart[] = [1, 0];
export const TIME_FORMATS: readonly TimeFormat[] = ["24h", "12h"];
export const DATE_FORMATS: readonly DateFormat[] = ["DD.MM.YYYY", "YYYY-MM-DD", "MM/DD/YYYY"];

function pick<T>(allowed: readonly T[], value: unknown, fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/** Builds settings from stored values, falling back to defaults for anything missing or invalid. */
export function settingsFromStored(stored: Record<string, unknown>): AppSettings {
  return {
    language: pick(LANGUAGES, stored.language, DEFAULT_SETTINGS.language),
    weekStart: pick(WEEK_STARTS, stored.weekStart, DEFAULT_SETTINGS.weekStart),
    timeFormat: pick(TIME_FORMATS, stored.timeFormat, DEFAULT_SETTINGS.timeFormat),
    dateFormat: pick(DATE_FORMATS, stored.dateFormat, DEFAULT_SETTINGS.dateFormat),
  };
}
