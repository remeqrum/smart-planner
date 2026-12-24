import type { TimeBlock } from "../../data/timeBlocksRepository";
import { addDays, addMinutesToInstant, fromInstant, minutesBetween, nextHalfHour, toInstant } from "../../lib/time";

export const DEFAULT_BLOCK_MINUTES = 60;

/** A time block as the user edits it. An end at or before the start is on the next day. */
export interface BlockForm {
  date: string;
  start: string;
  end: string;
}

export const isValidBlock = (f: BlockForm) => f.date !== "" && f.start !== "" && f.end !== "" && f.start !== f.end;

export function blockFormFrom(block: Pick<TimeBlock, "start" | "end">, timeZone: string): BlockForm {
  const start = fromInstant(block.start, timeZone);
  return { date: start.date, start: start.time, end: fromInstant(block.end, timeZone).time };
}

export function blockTimes(f: BlockForm, timeZone: string): Pick<TimeBlock, "start" | "end" | "timeZone"> {
  const endDate = f.end <= f.start ? addDays(f.date, 1) : f.date;
  return { start: toInstant(f.date, f.start, timeZone), end: toInstant(endDate, f.end, timeZone), timeZone };
}

/** An hour from the next half hour, or at the same time on another day. */
export function newBlockForm(timeZone: string, date?: string): BlockForm {
  const next = nextHalfHour(timeZone);
  const start = toInstant(date ?? next.date, next.time, timeZone);
  return blockFormFrom({ start, end: addMinutesToInstant(start, DEFAULT_BLOCK_MINUTES) }, timeZone);
}

/** Moving the start keeps the length. */
export function withStart(f: BlockForm, start: string, timeZone: string): BlockForm {
  if (!isValidBlock(f) || start === "") return { ...f, start };
  const old = blockTimes(f, timeZone);
  const from = toInstant(f.date, start, timeZone);
  return { ...f, start, end: fromInstant(addMinutesToInstant(from, minutesBetween(old.start, old.end)), timeZone).time };
}
