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

/** Long weekday + day + month in the UI language, e.g. "среда, 3 декабря". */
export function formatLongDay(date: Date, language: string): string {
  return new Intl.DateTimeFormat(language, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}
