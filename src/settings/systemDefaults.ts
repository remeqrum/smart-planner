import type { UnitSystem } from "../lib/units";
import type { AppSettings, DateFormat, Language, TimeFormat, WeekStart } from "./model";

/** Locale of the operating system, as reported by the webview. */
export function systemLocale(): string {
  return typeof navigator !== "undefined" && navigator.language ? navigator.language : "en-US";
}

function language(locale: string): Language {
  return locale.toLowerCase().startsWith("ru") ? "ru" : "en";
}

function weekStart(locale: string): WeekStart {
  try {
    const loc = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
      weekInfo?: { firstDay: number };
    };
    const info = loc.getWeekInfo?.() ?? loc.weekInfo;
    return info?.firstDay === 7 ? 0 : 1;
  } catch {
    return 1;
  }
}

function timeFormat(locale: string): TimeFormat {
  try {
    const cycle = new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions().hourCycle;
    return cycle === "h11" || cycle === "h12" ? "12h" : "24h";
  } catch {
    return "24h";
  }
}

function dateFormat(locale: string): DateFormat {
  try {
    const order = new Intl.DateTimeFormat(locale, { year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date(2026, 10, 25))
      .map((p) => p.type)
      .filter((t) => t === "year" || t === "month" || t === "day");
    if (order[0] === "year") return "YYYY-MM-DD";
    if (order.indexOf("month") < order.indexOf("day")) return "MM/DD/YYYY";
    return "DD.MM.YYYY";
  } catch {
    return "DD.MM.YYYY";
  }
}

/** Pounds and miles are used in the United States, everywhere else the metric system is at least understood. */
function unitSystem(locale: string): UnitSystem {
  return /[-_]US\b/i.test(locale) ? "imperial" : "metric";
}

/** Kilograms to add next time, 5 lb or 2.5 kg: the smallest plates of a gym, one on each side. */
export const WEIGHT_STEPS: Record<UnitSystem, number> = { metric: 2.5, imperial: 2.268 };

/**
 * Defaults for a fresh install, derived from the system locale so the app
 * fits any user. Everything can be changed in Settings.
 */
export function systemDefaults(locale: string = systemLocale()): AppSettings {
  const units = unitSystem(locale);
  return {
    language: language(locale),
    weekStart: weekStart(locale),
    timeFormat: timeFormat(locale),
    dateFormat: dateFormat(locale),
    themeStyle: "sheet",
    themePalette: "ink",
    colorMode: "system",
    closeToTray: true,
    autoBackup: true,
    units,
    progressionWeight: WEIGHT_STEPS[units],
    progressionReps: 1,
    progressionPercent: 5,
    muscleIdleDays: 10,
    waterAmounts: [200, 250, 500],
  };
}
