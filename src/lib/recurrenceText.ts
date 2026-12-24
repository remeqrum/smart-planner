import type { TFunction } from "i18next";
import type { DateFormat } from "../settings/model";
import { formatDateString } from "./format";
import { formFromRule, monthDayOf, monthWeekdayOf } from "./recurrence";
import { dateToJs } from "./time";

/** Weekday name for an ISO number (1 = Monday). 2024-01-01 was a Monday. */
export function weekdayName(weekday: number, language: string, width: "short" | "long" = "short"): string {
  return new Intl.DateTimeFormat(language, { weekday: width }).format(new Date(2024, 0, weekday));
}

export function monthWeekdayText(position: number, weekday: number, t: TFunction): string {
  return position < 0 ? t(`recurrence.lastWeekday.${weekday}`) : t(`recurrence.nthWeekday.${weekday}`, { nth: t(`recurrence.nth.${position}`) });
}

/** A rule in words, e.g. "Every 2 wk.: Mon, Wed, until 31.12.2026". */
export function describeRule(rule: string, startDate: string, t: TFunction, language: string, dateFormat: DateFormat): string {
  const form = formFromRule(rule, startDate);
  const { frequency, interval } = form;
  if (frequency === "none") return "";
  let text = interval === 1 ? t(`recurrence.every.${frequency}`) : t(`recurrence.everyN.${frequency}`, { n: interval });

  if (frequency === "weekly") {
    text += `: ${form.weekdays.map((d) => weekdayName(d, language)).join(", ")}`;
  } else if (frequency === "monthly") {
    const byWeekday = monthWeekdayOf(rule);
    const day = monthDayOf(rule);
    if (byWeekday) text += `: ${monthWeekdayText(byWeekday.position, byWeekday.weekday, t)}`;
    else if (day) text += `: ${t(day > 28 ? "recurrence.monthDayOrLast" : "recurrence.monthDay", { day })}`;
  } else if (frequency === "yearly") {
    text += `: ${new Intl.DateTimeFormat(language, { day: "numeric", month: "long" }).format(dateToJs(startDate))}`;
  }

  if (form.end === "until") text += `, ${t("recurrence.untilDate", { date: formatDateString(form.until, dateFormat) })}`;
  if (form.end === "count") text += `, ${t("recurrence.times", { n: form.count })}`;
  return text;
}
