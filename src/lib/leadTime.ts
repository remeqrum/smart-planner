/** Units a reminder can be set in, in minutes. */
export const LEAD_UNITS = { minutes: 1, hours: 60, days: 1440 } as const;
export type LeadUnit = keyof typeof LEAD_UNITS;

/** The largest unit that divides the lead time evenly: 120 is 2 hours, 90 is 90 minutes. */
export function nearestUnit(minutes: number): { amount: number; unit: LeadUnit } {
  for (const unit of ["days", "hours"] as const) {
    if (minutes > 0 && minutes % LEAD_UNITS[unit] === 0) return { amount: minutes / LEAD_UNITS[unit], unit };
  }
  return { amount: minutes, unit: "minutes" };
}
