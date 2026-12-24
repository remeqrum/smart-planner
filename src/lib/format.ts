import type { DateFormat, TimeFormat } from "../settings/model";

const pad = (n: number) => String(n).padStart(2, "0");

export function formatDate(date: Date, format: DateFormat): string {
  const d = pad(date.getDate());
  const m = pad(date.getMonth() + 1);
  const y = date.getFullYear();
  switch (format) {
    case "DD.MM.YYYY":
      return `${d}.${m}.${y}`;
    case "YYYY-MM-DD":
      return `${y}-${m}-${d}`;
    case "MM/DD/YYYY":
      return `${m}/${d}/${y}`;
  }
}

export function formatTime(date: Date, format: TimeFormat): string {
  const h = date.getHours();
  const min = pad(date.getMinutes());
  if (format === "24h") return `${pad(h)}:${min}`;
  const suffix = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${min} ${suffix}`;
}

/** File size with a unit in the UI language, e.g. "1,2 MB". */
export function formatFileSize(bytes: number, language: string): string {
  const units = ["byte", "kilobyte", "megabyte", "gigabyte"] as const;
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return new Intl.NumberFormat(language, { style: "unit", unit: units[unit], unitDisplay: "short", maximumFractionDigits: value < 10 && unit > 0 ? 1 : 0 }).format(value);
}

/** Whole percent of a share from 0 to 1, e.g. "82 %" or "82%" as the language writes it. */
export function formatPercent(share: number, language: string): string {
  return new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 0 }).format(share);
}

/** Long weekday + day + month in the UI language, e.g. "среда, 3 декабря". */
export function formatLongDay(date: Date, language: string): string {
  return new Intl.DateTimeFormat(language, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}

/** Day and month in words, with the year only when it is not the current one, e.g. "22 декабря". */
export function formatDayMonth(date: string, today: string, language: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const year = date.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric";
  return new Intl.DateTimeFormat(language, { day: "numeric", month: "long", year }).format(new Date(y, m - 1, d));
}

/** Formats a YYYY-MM-DD string with the user's date format. */
export function formatDateString(date: string, format: DateFormat): string {
  const [y, m, d] = date.split("-");
  return formatDate(new Date(Number(y), Number(m) - 1, Number(d)), format);
}

/** Local wall-clock time of a UTC instant. */
export function formatInstantTime(instant: string, format: TimeFormat): string {
  return formatTime(new Date(instant), format);
}

/**
 * Short relative label for a date near today: "today", "tomorrow", "yesterday" keys,
 * or null when the plain date should be shown.
 */
export function relativeDayKey(date: string, today: string, tomorrow: string, yesterday: string): "today" | "tomorrow" | "yesterday" | null {
  if (date === today) return "today";
  if (date === tomorrow) return "tomorrow";
  if (date === yesterday) return "yesterday";
  return null;
}
