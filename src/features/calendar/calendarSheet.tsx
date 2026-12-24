import type { CalendarOptions } from "@fullcalendar/react";

const isDayOff = (date: Date) => date.getDay() === 0 || date.getDay() === 6;

/** Days as in a printed calendar: big numbers, days off in red, today in reverse. */
export const SHEET_OPTIONS: Pick<CalendarOptions, "dayHeaderContent" | "dayHeaderClass" | "dayCellTopInnerClass"> = {
  dayHeaderContent: (info) => (
    <span className={`ui-day-head ${isDayOff(info.date) && !info.isToday ? "ui-day-off" : ""}`}>
      {info.weekdayText}
      {info.dayNumberText && <span className="ui-number">{info.dayNumberText}</span>}
    </span>
  ),
  dayHeaderClass: (info) => (info.isToday && info.dayNumberText ? "ui-day-today" : ""),
  dayCellTopInnerClass: (info) => `${info.view.type === "multiMonthYear" ? "" : "ui-month-day"} ${isDayOff(info.date) ? "ui-day-off" : ""}`,
};
