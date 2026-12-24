import { en as chronoEn } from "chrono-node";
import * as chronoRu from "chrono-node/ru";
import { Temporal } from "temporal-polyfill";
import { buildRule, defaultRecurrence, isLastOfMonth, MAX_COUNT, MAX_INTERVAL, nthOfMonth, occurrenceOnOrAfter, weekdayOf, type Frequency, type RecurrenceForm } from "../recurrence";
import { addDays, daysBetween } from "../time";
import { EN, RU, SK, type LanguageWords, type RelativeDay } from "./languages";

/**
 * Offline parser of phrases such as "созвон с Игорем завтра в 15" or "dentist next friday at 9:30".
 * Every language is tried and the one that explains most of the text wins. What is left is the title.
 */

export interface PhraseContext {
  /** Local date and time now: YYYY-MM-DD and HH:MM. */
  today: string;
  now: string;
  /** Meaning of 05/07 when the text itself does not tell. */
  monthFirst?: boolean;
  /** Existing names, so "@Home repairs" can contain spaces. */
  projects?: string[];
  tags?: string[];
}

export interface ParsedPhrase {
  kind: "event" | "task";
  title: string;
  /** YYYY-MM-DD, null when the phrase has no date. */
  date: string | null;
  /** HH:MM, null for a whole day. */
  time: string | null;
  /** Last day (inclusive) and end time, null when the phrase does not tell. */
  endDate: string | null;
  endTime: string | null;
  recurrence: RecurrenceForm | null;
  tags: string[];
  project: string | null;
  /** 0 when not given. */
  priority: 0 | 1 | 2 | 3;
}

const DAY = 24 * 60;
const DEFAULT_MINUTES = 60;
/** Replaces recognized text, so nothing matches it twice. Not a letter, a digit or a space. */
const TAKEN = "\u0000";
/** Stands for a digit that is not a part of a date or a time. */
const HIDDEN = "\u0001";
const START = "(?<![\\p{L}\\p{N}])";
const END = "(?![\\p{L}\\p{N}])";

/** Lower case without Latin diacritics, ё as е. Keeps the length, so positions match the original. */
function fold(text: string): string {
  return [...text]
    .map((char) => {
      const lower = char.toLowerCase();
      const base = /\p{Script=Latin}/u.test(lower) ? lower.normalize("NFD").replace(/\p{M}/gu, "") : lower === "ё" ? "е" : lower;
      return base.length === char.length ? base : char;
    })
    .join("");
}

const group = (sources: string[]) => `(?:${sources.join("|")})`;
const cache = new Map<string, RegExp>();
function regex(source: string): RegExp {
  let re = cache.get(source);
  if (!re) cache.set(source, (re = new RegExp(source, "u")));
  return re;
}
const whole = (source: string) => regex(`^(?:${source})$`);
const indexIn = (sources: string[], word: string) => sources.findIndex((s) => whole(s).test(word));

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (minutes: number) => `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

function makeDate(year: number, month: number, day: number): string | null {
  try {
    return Temporal.PlainDate.from({ year, month, day }, { overflow: "reject" }).toString();
  } catch {
    return null;
  }
}

/** The first date from `from` on that passes the test, within four years (29 February). */
function firstDate(from: string, test: (date: string) => boolean): string | null {
  for (let i = 0; i < 1470; i++) {
    const date = addDays(from, i);
    if (test(date)) return date;
  }
  return null;
}

const dayOf = (date: string) => Number(date.slice(8));

interface Rule {
  frequency: Exclude<Frequency, "none">;
  interval?: number;
  weekdays?: number[];
  /** Position of the weekday in the month, -1 is the last. */
  nth?: number;
  monthDay?: number;
  yearDate?: string;
}

/** Marks and names that look the same in every language. */
interface Marks {
  tags: string[];
  project: string | null;
  priority: 0 | 1 | 2 | 3;
}

class Phrase {
  readonly original: string;
  text: string;
  /** Recognized characters, and whether they include a word of the language, not just "at 5". */
  score = 0;
  strong = false;

  constructor(original: string) {
    this.original = original;
    this.text = fold(original);
  }

  /** Finds the source as separate words and marks it as recognized unless `use` returns false. */
  take(source: string, use: (match: RegExpExecArray) => boolean | void): boolean {
    const match = regex(`${START}(?:${source})${END}`).exec(this.text);
    if (!match || use(match) === false) return false;
    this.mark(match.index, match[0].length);
    return true;
  }

  mark(start: number, length: number): void {
    const found = this.text.slice(start, start + length);
    this.score += found.replaceAll(TAKEN, "").length;
    if (/\p{L}{3,}/u.test(found)) this.strong = true;
    this.text = this.text.slice(0, start) + TAKEN.repeat(length) + this.text.slice(start + length);
  }

  /** Hides the numbers in the source from everything that looks for dates and times. */
  hideNumbers(source: string): void {
    this.text = this.text.replace(new RegExp(`${START}(?:${source})${END}`, "gu"), (found) => found.replace(/\d/g, HIDDEN));
  }

  title(): string {
    let title = "";
    // By index, not by character: an emoji takes two places in both strings.
    for (let i = 0; i < this.text.length; i++) title += this.text[i] === TAKEN ? " " : this.original[i];
    title = title
      .replace(/\s+([,.;:!?])/g, "$1")
      .replace(/([,;:])(?:\s*[,;:])+/g, "$1")
      .replace(/\s+/g, " ")
      .replace(/^[\s,.;:–-]+|[\s,;:–-]+$/g, "")
      .replace(/(?<!\p{L})\.$/u, "");
    // "iPhone" stays as it is.
    return /^\p{Ll}(?!\p{Lu})/u.test(title) ? title[0].toLocaleUpperCase() + title.slice(1) : title;
  }
}

function readMarks(p: Phrase, ctx: PhraseContext): Marks {
  const marks: Marks = { tags: [], project: null, priority: 0 };
  const find = (sign: string, known: string[], use: (name: string) => void) => {
    const names = [...known].sort((a, b) => b.length - a.length);
    // "#42" is a number, not a tag.
    const pattern = regex(`(?<![^\\s\\u0000])${sign}(?=[\\p{N}_-]*\\p{L})`);
    for (let match = pattern.exec(p.text); match; match = pattern.exec(p.text)) {
      const from = match.index + 1;
      const rest = p.text.slice(from);
      const existing = names.find((n) => rest.startsWith(fold(n)) && !/^[\p{L}\p{N}_]/u.test(rest.slice(n.length)));
      const length = existing?.length ?? /^[\p{L}\p{N}_-]+/u.exec(rest)![0].length;
      const typed = p.original.slice(from, from + length).replaceAll("_", " ").trim();
      use(existing ?? names.find((n) => fold(n) === fold(typed)) ?? typed);
      p.text = p.text.slice(0, match.index) + TAKEN.repeat(length + 1) + p.text.slice(from + length);
    }
  };
  find("#", ctx.tags ?? [], (name) => void (marks.tags.some((t) => fold(t) === fold(name)) || marks.tags.push(name)));
  find("@", ctx.projects ?? [], (name) => (marks.project = name));

  const priorities = [RU, EN, SK].flatMap((l) => l.priorities);
  const match = regex(`(?<![^\\s\\u0000])!([1-3]|${priorities.map(([s]) => s).join("|")})${END}`).exec(p.text);
  if (match) {
    // !1 is the most important one, like in other planners.
    marks.priority = /\d/.test(match[1]) ? ((4 - Number(match[1])) as 1 | 2 | 3) : priorities.find(([s]) => whole(s).test(match[1]))![1];
    p.text = p.text.slice(0, match.index) + TAKEN.repeat(match[0].length) + p.text.slice(match.index + match[0].length);
  }
  return marks;
}

class LanguageParser {
  private date: string | null = null;
  private endDate: string | null = null;
  private time: number | null = null;
  private endTime: number | null = null;
  private rule: Rule | null = null;
  private until: string | null = null;
  private count: number | null = null;
  private deadline = false;
  private readonly weekday: string;
  private readonly month: string;
  private readonly number: string;
  private readonly dateSource: string;
  private readonly clockSource: string;

  constructor(
    private readonly l: LanguageWords,
    private readonly p: Phrase,
    private readonly ctx: PhraseContext,
  ) {
    this.weekday = group(l.weekdays);
    this.month = group(l.months);
    this.number = `(?:\\d{1,3}|${l.numbers.map(([s]) => s).join("|")})`;
    const year = `(?:,?\\s*\\d{4}(?![:\\d])${l.yearEnding})?`;
    const names = [
      "\\d{4}-\\d{2}-\\d{2}",
      `\\d{1,2}${l.dayEnding}\\s*${this.month}${END}${year}`,
      ...(l.monthBeforeDay ? [`${this.month}\\s+\\d{1,2}(?:st|nd|rd|th)?${END}(?!:)${year}`] : []),
      // "24/7" means always, not the 24th of July.
      "(?!24/7(?![\\d/]))\\d{1,2}[./]\\s?\\d{1,2}(?:[./]\\s?(?:\\d{4}|\\d{2}))?(?!\\d)\\.?",
      ...l.relativeDays.map(([s]) => s),
      `(?:(?:${l.next}|${l.this})\\s+)?${this.weekday}`,
      ...(l.shortWeekdays ? [`(?<=${START}(?:${l.on}|${l.deadline}|${l.from}|${l.to}|${l.next}|${l.this})\\s+)${group(l.shortWeekdays)}`, `(?:${l.next}|${l.this})\\s+${group(l.shortWeekdays)}`] : []),
      l.dayOnly.replace("(\\d", "(?:\\d"),
    ];
    this.dateSource = group(names);
    this.clockSource = `(?:${l.half.pattern}${group(l.half.hours)}(?:\\s+(?:${l.am}|${l.pm}))?|\\d{1,2}(?:[:.]\\d{2})?(?:\\s*(?:${l.clockUnit})${END})?(?:\\s*(?:${l.am}|${l.pm}))?)`;
  }

  parse(): Omit<ParsedPhrase, keyof Marks | "title"> | null {
    this.p.hideNumbers(this.l.counted);
    this.readRule();
    this.readDateRange();
    if (this.rule) this.readRuleEnd();
    this.readTimeRange();
    this.readOffset();
    const minutes = this.readDuration();
    this.readDate();
    this.readTime();
    if (this.date === null && this.time === null && !this.rule) this.askChrono();
    return this.result(minutes);
  }

  // Numbers and dates

  private numberOf(text: string | undefined): number {
    if (!text) return 1;
    if (/^\d+$/.test(text)) return Number(text);
    return this.l.numbers.find(([s]) => whole(s).test(text))?.[1] ?? 1;
  }

  private weekdayIn(text: string): number {
    const { weekdays, shortWeekdays = [], repeatedWeekdays } = this.l;
    const word = text.trim().split(/\s+/).at(-1)!;
    return Math.max(indexIn(weekdays, word), indexIn(shortWeekdays, word), indexIn(repeatedWeekdays, word)) + 1 || weekdays.findIndex((s) => regex(`^(?:${s})`).test(word)) + 1;
  }

  private relative(day: RelativeDay): string {
    const { today } = this.ctx;
    const monday = addDays(today, 1 - weekdayOf(today));
    if ("days" in day) return addDays(today, day.days);
    if ("nextWeek" in day) return addDays(monday, 7);
    if ("weekend" in day) return day.weekend === "next" ? addDays(monday, 12) : weekdayOf(today) === 7 ? today : addDays(monday, 5);
    const month = Temporal.PlainDate.from(today).with({ day: 1 });
    if ("monthStart" in day) return month.add({ months: day.monthStart }).toString();
    return month.add({ months: day.monthEnd + 1 }).subtract({ days: 1 }).toString();
  }

  /** A day and month on or after `floor`, this year or a later one. */
  private dayMonth(day: number, month: number, year: string | undefined, floor: string): string | null {
    if (year) return makeDate(year.length === 2 ? 2000 + Number(year) : Number(year), month, day);
    const start = Number(floor.slice(0, 4));
    // Four years ahead there is a 29 February.
    for (let y = start; y <= start + 4; y++) {
      const date = makeDate(y, month, day);
      if (date && date >= floor) return date;
    }
    return null;
  }

  private dateIn(text: string, floor = this.ctx.today): string | null {
    const { l } = this;
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return makeDate(Number(text.slice(0, 4)), Number(text.slice(5, 7)), dayOf(text));

    const relative = l.relativeDays.find(([s]) => whole(s).test(text));
    if (relative) return this.relative(relative[1]);

    const byName = regex(`^(\\d{1,2})${l.dayEnding}\\s*(${this.month})(?:,?\\s*(\\d{4}))?`).exec(text);
    if (byName) return this.dayMonth(Number(byName[1]), indexIn(l.months, byName[2]) + 1, byName[3], floor);
    const monthFirst = regex(`^(${this.month})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(\\d{4}))?`).exec(text);
    if (monthFirst) return this.dayMonth(Number(monthFirst[2]), indexIn(l.months, monthFirst[1]) + 1, monthFirst[3], floor);

    const numeric = /^(\d{1,2})([./])\s?(\d{1,2})(?:[./]\s?(\d{4}|\d{2}))?\.?$/.exec(text);
    if (numeric) {
      let [day, month] = [Number(numeric[1]), Number(numeric[3])];
      if (numeric[2] === "/" && l.id === "en" && ((this.ctx.monthFirst && month <= 31 && day <= 12) || month > 12)) [day, month] = [month, day];
      return this.dayMonth(day, month, numeric[4], floor);
    }

    const dayOnly = whole(l.dayOnly).exec(text);
    if (dayOnly) return firstDate(floor, (d) => dayOf(d) === Number(dayOnly[1]));

    const weekday = this.weekdayIn(text);
    if (weekday === 0) return null;
    if (regex(`^(?:${l.next})\\s`).test(text)) return addDays(floor, 7 - weekdayOf(floor) + weekday);
    return firstDate(addDays(floor, 1), (d) => weekdayOf(d) === weekday);
  }

  // Repeats

  private readRule(): void {
    const { l, p } = this;
    const { units } = l;
    const every = `(?:${l.every})`;
    const set = (rule: Rule) => void (this.rule = rule);
    const list = (names: string[]) => `(${group(names)}(?:(?:\\s*,\\s*|\\s+(?:${l.and})\\s+|\\s*,\\s*(?:${l.and})\\s+)${group(names)})*)`;
    const daysIn = (text: string, names: string[]) => {
      const words = text.split(regex(`\\s*,\\s*(?:(?:${l.and})\\s+)?|\\s+(?:${l.and})\\s+`));
      return [...new Set(words.map((w) => indexIn(names, w) + 1 || this.weekdayIn(w)))].sort((a, b) => a - b);
    };
    const allWeekdays = l.weekdays.map((s, i) => (l.shortWeekdays ? `${s}|${l.shortWeekdays[i]}` : s));
    const ordinal = `(${l.ordinals.map(([s]) => s).join("|")})`;
    const ordinalOf = (text: string) => l.ordinals.find(([s]) => whole(s).test(text))![1];
    const unit = `(?:(${units.day})|(${units.week})|(${units.month})|(${units.year}))`;
    const frequencyOf = (m: RegExpExecArray, at: number): Rule["frequency"] => (m[at] ? "daily" : m[at + 1] ? "weekly" : m[at + 2] ? "monthly" : "yearly");

    const found =
      p.take(`(?:(?:${l.on})\\s+)?(?:${l.lastDayOfMonth})|${every}\\s+(?:${l.lastDayOfMonth})`, () => set({ frequency: "monthly", monthDay: 31 })) ||
      p.take(l.workdays, () => set({ frequency: "weekly", weekdays: [1, 2, 3, 4, 5] })) ||
      p.take(l.weekends, () => set({ frequency: "weekly", weekdays: [6, 7] })) ||
      p.take(`(?:(?:${l.on})\\s+)?(?:the\\s+)?(?:${every}\\s+)?${ordinal}\\s+(${this.weekday})\\s+(?:${l.ofMonth})`, (m) => set({ frequency: "monthly", nth: ordinalOf(m[1]), weekdays: [this.weekdayIn(m[2])] })) ||
      p.take(`${every}\\s+(?:${l.other})\\s+${list(allWeekdays)}`, (m) => set({ frequency: "weekly", interval: 2, weekdays: daysIn(m[1], allWeekdays) })) ||
      p.take(`${every}\\s+${list(allWeekdays)}`, (m) => set({ frequency: "weekly", weekdays: daysIn(m[1], allWeekdays) })) ||
      p.take(`${every}\\s+(\\d{1,2}${l.dayEnding}\\s*${this.month}${l.monthBeforeDay ? `|${this.month}\\s+\\d{1,2}(?:st|nd|rd|th)?` : ""})`, (m) => {
        const date = this.dateIn(m[1]);
        if (!date) return false;
        set({ frequency: "yearly", yearDate: date.slice(5) });
      }) ||
      p.take(`(?:(?:${l.on})\\s+)?(?:the\\s+)?(\\d{1,2})${l.id === "sk" ? "\\.?" : "(?:-?(?:го|е|ое)|st|nd|rd|th)?"}(?:\\s+числ[оа])?\\s+(?:${l.ofEveryMonth})`, (m) => this.setMonthDay(m[1])) ||
      p.take(`${every}\\s+(?:${l.other})\\s+${unit}`, (m) => set({ frequency: frequencyOf(m, 1), interval: 2 })) ||
      p.take(`(?:${every}|${l.onceIn})\\s+(?:(${this.number})\\s+)?${unit}`, (m) => {
        const interval = this.numberOf(m[1]);
        if (!Number.isInteger(interval) || interval < 1 || interval > MAX_INTERVAL) return false;
        set({ frequency: frequencyOf(m, 2), interval });
      }) ||
      p.take(`${every}\\s+(${l.everyPart.map(([s]) => s).join("|")})`, (m) => {
        set({ frequency: "daily" });
        this.time = l.everyPart.find(([s]) => whole(s).test(m[1]))![1];
      }) ||
      p.take(`${every}\\s+${l.everyMonthDay}`, (m) => this.setMonthDay(m[1])) ||
      p.take(`(?:${l.repeatedPrefix})\\s*${list(l.repeatedWeekdays)}`, (m) => set({ frequency: "weekly", weekdays: daysIn(m[1], l.repeatedWeekdays) })) ||
      p.take(`(${l.adverbs.map(([s]) => s).join("|")})`, (m) => set({ frequency: l.adverbs.find(([s]) => whole(s).test(m[1]))![1] })) ||
      (l.id === "ru" && (p.take("через\\s+день", () => set({ frequency: "daily", interval: 2 })) || p.take(`(?:${every}|раз\\s+в)\\s+полгода`, () => set({ frequency: "monthly", interval: 6 }))));

    // "every 2 weeks on Mondays", "раз в 2 недели по средам", "еженедельно по пятницам".
    const rule = this.rule as Rule | null;
    if (found && rule?.frequency === "weekly" && !rule.weekdays) {
      const days = (m: RegExpExecArray) => void (rule.weekdays = daysIn(m[1], allWeekdays));
      if (!p.take(`(?:${l.repeatedPrefix})\\s*${list(l.repeatedWeekdays)}`, (m) => void (rule.weekdays = daysIn(m[1], l.repeatedWeekdays)))) p.take(`(?:${l.on})\\s+${list(allWeekdays)}`, days);
    }
    // "každý mesiac 15.": the other languages mark such a day clearly enough to be read as a date.
    if (l.id === "sk" && rule?.frequency === "monthly" && !rule.monthDay && !rule.nth) p.take("(\\d{1,2})\\.(?=\\s|$)", (m) => this.setMonthDay(m[1]));
  }

  private setMonthDay(text: string): boolean {
    const day = Number(text);
    if (day < 1 || day > 31) return false;
    this.rule = { frequency: "monthly", monthDay: day };
    return true;
  }

  private readRuleEnd(): void {
    const { l, p } = this;
    p.take(`(?:${l.deadline}|${l.to})\\s+(${this.dateSource})`, (m) => {
      this.until = this.dateIn(m[1]);
      return this.until !== null;
    });
    p.take(`(\\d{1,3})\\s*(?:${l.times})`, (m) => {
      this.count = Math.min(MAX_COUNT, Number(m[1]));
      return this.count > 0;
    });
  }

  // Dates

  private readDateRange(): void {
    const { l, p } = this;
    if (this.rule) return;
    const read = (m: RegExpExecArray) => {
      const [, from, to] = m;
      const last = this.dateIn(to);
      if (!last) return false;
      let first: string | null;
      const day = /^(\d{1,2})\D{0,4}$/.exec(from.trim());
      if (day) {
        // "20-27 July": the month is said once, after the second day.
        const end = Temporal.PlainDate.from(last);
        const start = Number(day[1]) <= end.day ? end : end.subtract({ months: 1 });
        first = makeDate(start.year, start.month, Number(day[1]));
        if (first && first < this.ctx.today && !/\d{4}/.test(to) && last < this.ctx.today) first = null;
      } else {
        first = this.dateIn(from);
      }
      if (!first) return false;
      this.date = first;
      this.endDate = last >= first ? last : (this.dateIn(to, first) ?? first);
      return daysBetween(first, this.endDate) <= 366;
    };
    const dayBefore = `\\d{1,2}(?:${l.id === "sk" ? "\\." : l.id === "ru" ? "-?го" : "st|nd|rd|th"})?`;
    const named = `(?:\\d{1,2}${l.dayEnding}\\s*${this.month}${END}(?:,?\\s*\\d{4}${l.yearEnding})?${l.monthBeforeDay ? `|${this.month}\\s+\\d{1,2}(?:st|nd|rd|th)?${END}(?:,?\\s*\\d{4})?` : ""}|\\d{1,2}[./]\\s?\\d{1,2}(?:[./]\\s?\\d{2,4})?\\.?)`;
    const dash = "\\s*[-–—]\\s*";
    void (
      p.take(`(?:${l.from})\\s+(?:the\\s+)?(${this.dateSource}|${dayBefore})\\s+(?:${l.to})\\s+(?:the\\s+)?(${this.dateSource})`, read) ||
      p.take(`(${named}|${dayBefore})${dash}(${named})`, read) ||
      (l.monthBeforeDay &&
        // "July 20-27", "from July 20 to 27"
        p.take(`(?:(?:${l.from}|${l.on})\\s+)?(${this.month}\\s+)(\\d{1,2})(?:st|nd|rd|th)?(?:${dash}|\\s+(?:${l.to})\\s+)(\\d{1,2})(?:st|nd|rd|th)?(?!:)`, (m) => {
          const last = this.dateIn(m[1] + m[3]);
          const first = last && `${last.slice(0, 8)}${pad(Number(m[2]))}`;
          if (!first || first > last) return false;
          [this.date, this.endDate] = [first, last];
        }))
    );
  }

  private readDate(): void {
    const { l, p } = this;
    if (this.date) return;
    const accept = (text: string, hasPreposition: boolean) => {
      // "2.5 kg" is not the second of May.
      if (/^\d{1,2}\.\d$/.test(text) && !hasPreposition) return false;
      this.date = this.dateIn(text);
      return this.date !== null;
    };
    const unitAfter = "(?!\\s*(?:%|€|\\$|₽|(?:кг|гр?|мл|л|км|см|м|руб|р|kg|g|ml|l|km|cm|m|eur|usd)(?![\\p{L}])))";
    const source = `(${this.dateSource})${unitAfter}`;
    void (
      (this.rule && p.take(`(?:${l.since})\\s+${source}`, (m) => accept(m[1], true))) ||
      (!this.rule && p.take(`(?:${l.since})\\s+${source}`, (m) => !/^\d{1,2}\.\d{2}$/.test(m[1]) && accept(m[1], true))) ||
      (!this.rule && p.take(`(?:${l.deadline})\\s+(?:the\\s+)?${source}`, (m) => accept(m[1], true) && (this.deadline = true))) ||
      p.take(`(?:${l.on})\\s+${source}`, (m) => {
        // "в 9.10" is a time.
        return !(l.id === "ru" && /^во?\s+\d{1,2}\.\d{2}$/.test(m[0])) && accept(m[1], true);
      }) ||
      p.take(`(?<!${START}(?:${l.at})\\s+)${source}`, (m) => accept(m[1], false)) ||
      (l.monthBeforeDay && l.shortWeekdays && p.take(`(${group(l.shortWeekdays)})(?=\\s+(?:${l.at})\\s+\\d)`, (m) => accept(m[1], false)))
    );
  }

  /** "через 3 дня", "in 2 hours". */
  private readOffset(): void {
    const { l, p, ctx } = this;
    if (this.date || this.rule) return;
    const { units } = l;
    const moment = (minutes: number) => {
      // Rounded to five minutes: nobody plans for 14:37.
      const at = Math.ceil((minutesOf(ctx.now) + minutes) / 5) * 5;
      this.date = addDays(ctx.today, Math.floor(at / DAY));
      this.time = at % DAY;
    };
    void (
      p.take(`(?:${l.within})\\s+(?:${l.halfHour})`, () => moment(30)) ||
      p.take(`(?:${l.within})\\s+(?:${l.hourAndHalf})`, () => moment(90)) ||
      // "через неделю в понедельник"
      p.take(`(?:${l.within})\\s+(?:${units.week})[\\s,]+(?:${l.on})\\s+(${this.weekday})`, (m) => {
        this.date = addDays(ctx.today, 7 - weekdayOf(ctx.today) + this.weekdayIn(m[1]));
      }) ||
      p.take(`(?:${l.within})\\s+(?:(${this.number})\\s+)?(?:(${units.minute})|(${units.hour})|(${units.day})|(${units.week})|(${units.month})|(${units.year}))`, (m) => {
        const n = this.numberOf(m[1]);
        if (m[2]) return moment(n);
        if (m[3]) return moment(n * 60);
        if (!Number.isInteger(n)) return false;
        const today = Temporal.PlainDate.from(ctx.today);
        this.date = today.add(m[4] ? { days: n } : m[5] ? { weeks: n } : m[6] ? { months: n } : { years: n }).toString();
      })
    );
  }

  // Times

  private clockIn(text: string, afternoon = true): number | null {
    const { l } = this;
    const half = regex(`^(?:${l.half.pattern})(${group(l.half.hours)})`).exec(text);
    const am = regex(`(?:${l.am})$`).test(text);
    const pm = regex(`(?:${l.pm})$`).test(text);
    const night = regex(`(?:${l.night})$`).test(text);
    let hour: number;
    let minute: number;
    if (half) {
      const total = (indexIn(l.half.hours, half[1]) + 1) * 60 + l.half.shift;
      [hour, minute] = [Math.floor(total / 60), total % 60];
    } else {
      const digits = /^(\d{1,2})(?:[:.](\d{2}))?/.exec(text);
      const word = digits ? -1 : l.hourWords.findIndex((s) => regex(`^(?:${s})${END}`).test(text));
      if (!digits && word < 0) return null;
      hour = digits ? Number(digits[1]) : word + 1;
      minute = Number(digits?.[2] ?? 0);
    }
    if (hour > 24 || minute > 59 || (hour === 24 && minute > 0)) return null;
    if (night && hour >= 6 && hour < 12) hour += 12;
    else if (pm && hour < 12) hour += 12;
    else if (am && hour === 12) hour = 0;
    // "at 3" is in the afternoon; "03:00" and "at 7" are taken as written.
    else if (!am && !pm && afternoon && hour >= 1 && hour <= 5 && !text.startsWith("0")) hour += 12;
    return (hour % 24) * 60 + minute;
  }

  private readTimeRange(): void {
    const { l, p } = this;
    const read = (m: RegExpExecArray) => {
      // "10-11am": the mark counts for both.
      const mark = regex(`(?:${l.am}|${l.pm})$`);
      const first = mark.test(m[2]) && !mark.test(m[1]) ? `${m[1]} ${mark.exec(m[2])![0]}` : m[1];
      let start = this.clockIn(first);
      const end = this.clockIn(m[2]);
      if (start === null || end === null || start === end) return false;
      if (start > end && regex(`(?:${l.pm})$`).test(m[2]) && first !== m[1]) start = this.clockIn(m[1], false)!;
      [this.time, this.endTime] = [start, end];
    };
    const c = this.clockSource;
    const withMinutes = "\\d{1,2}[:.]\\d{2}";
    void (
      p.take(`(?:${l.from})\\s+(${c})\\s+(?:${l.to})\\s+(${c})`, read) ||
      p.take(`(?:(?:${l.at}|${l.from})\\s+)(${c})\\s*[-–—]\\s*(${c})`, read) ||
      p.take(`(${withMinutes})\\s*[-–—]\\s*(${withMinutes})`, read) ||
      (l.id === "en" && p.take(`(\\d{1,2}(?::\\d{2})?(?:\\s*(?:${l.am}|${l.pm}))?)\\s*(?:[-–—]|to)\\s*(\\d{1,2}(?::\\d{2})?\\s*(?:${l.am}|${l.pm}))`, read))
    );
  }

  /** Minutes of "на 2 часа", days of "на 3 дня" as a negative number. */
  private readDuration(): number | null {
    const { l, p } = this;
    const { units } = l;
    let result: number | null = null;
    void (
      p.take(`(?:${l.duration})\\s+(?:${l.halfHour})`, () => void (result = 30)) ||
      p.take(`(?:${l.duration})\\s+(?:${l.hourAndHalf})`, () => void (result = 90)) ||
      p.take(`(?:${l.duration})\\s+(?:(${this.number})\\s+)?(?:(${units.minute})|(${units.hour})|(${units.day})|(${units.week}))`, (m) => {
        const n = this.numberOf(m[1]);
        const days = m[4] ? n : m[5] ? n * 7 : 0;
        // "план на неделю" is not a length, "на неделю с 3 августа" is.
        if (days && !m[1] && !regex(`${START}(?:${l.since})\\s+${this.dateSource}`).test(p.text)) return false;
        if (n <= 0 || (days && (!Number.isInteger(n) || days > 366))) return false;
        result = days ? -days : m[2] ? n : n * 60;
      })
    );
    return result;
  }

  private readTime(): void {
    const { l, p } = this;
    if (this.time !== null && !this.rule) return;
    const part = `(?:${l.am}|${l.pm})`;
    // Written without "am", "утра" and the like: "вечером" next to it may tell.
    let plain: number | null = null;
    const set = (minutes: number | null, text = "") => {
      if (minutes === null) return false;
      this.time = minutes;
      const written = text ? this.clockIn(text, false) : null;
      if (written !== null && written < 12 * 60 && !regex(`${part}$`).test(text)) plain = written;
      return true;
    };
    const c = this.clockSource;
    const word = group(l.hourWords);
    const wordTime = l.hourWordNeedsUnit ? `(?:час${END}(?:\\s+${part})?|${word}\\s+(?:(?:${l.clockUnit})(?:\\s+${part})?|${part}))` : `${word}(?:\\s*(?:${l.clockUnit}))?(?:\\s+${part})?`;
    const notCount = `(?!\\s*(?:%|${l.units.day}|${l.units.week}|${l.units.month}|${l.units.year}|${l.units.minute}|раз|times|krat)${END})`;
    void (
      (!this.rule && !this.deadline && p.take(`(?:${l.deadline})\\s+(${c}|${wordTime})${notCount}`, (m) => set(this.clockIn(m[1]), m[1]) && (this.deadline = true))) ||
      p.take(`(?:${l.at}|${l.from})\\s+(${c}|${wordTime})${notCount}`, (m) => set(this.clockIn(m[1]), m[1])) ||
      p.take(`(\\d{1,2}:\\d{2}(?:\\s*${part})?|\\d{1,2}(?:\\s*(?:${l.clockUnit}))?\\s*${part})`, (m) => set(this.clockIn(m[1]), m[1])) ||
      l.dayParts.some(([source, minutes]) => p.take(source, () => set(minutes)))
    );
    if (plain !== null) {
      const hour = plain;
      // Noon and midnight say the time themselves.
      l.dayParts.slice(2).some(([source, minutes]) => p.take(source, () => void (this.time = minutes < 12 * 60 || (minutes >= 22 * 60 && hour < 6 * 60) ? hour : hour + 12 * 60)));
    }
  }

  /** chrono-node knows more ways to say a date in English and Russian ("within two weeks"). */
  private askChrono(): void {
    const { l, p, ctx } = this;
    if (l.id === "sk") return;
    const now = new Date(Number(ctx.today.slice(0, 4)), Number(ctx.today.slice(5, 7)) - 1, dayOf(ctx.today), Math.floor(minutesOf(ctx.now) / 60), minutesOf(ctx.now) % 60);
    const [found] = (l.id === "ru" ? chronoRu : chronoEn).parse(p.text, now, { forwardDate: true });
    if (!found) return;
    // "sun cream", "in march", "now": too little to be a date on its own.
    const { start, end } = found;
    if (!/\s/.test(found.text.trim()) || !(start.isCertain("day") || start.isCertain("weekday") || start.isCertain("hour"))) return;
    const dateOf = (c: typeof start) => makeDate(c.get("year")!, c.get("month")!, c.get("day")!);
    const timeOf = (c: typeof start) => (c.isCertain("hour") ? c.get("hour")! * 60 + (c.get("minute") ?? 0) : null);
    const date = dateOf(start);
    // "5 days ago" is not a plan.
    if (!date || date < ctx.today) return;
    this.date = date;
    this.time = timeOf(start);
    if (end) {
      const last = dateOf(end);
      if (this.time !== null) this.endTime = timeOf(end);
      else if (last && last > date) this.endDate = last;
    }
    p.mark(found.index, found.text.length);
  }

  // Result

  private result(minutes: number | null): Omit<ParsedPhrase, keyof Marks | "title"> | null {
    const { ctx, rule } = this;
    if (this.date === null && this.time === null && !rule) return null;
    const passed = this.time !== null && this.time <= minutesOf(ctx.now);
    const from = this.date ?? (passed ? addDays(ctx.today, 1) : ctx.today);
    const date = (rule && this.firstOf(rule, from)) || from;
    // "every day for 2 weeks" says how long to repeat, not how long each one is.
    if (rule && minutes !== null && minutes < 0) {
      if (!this.until && !this.count) this.until = addDays(date, -minutes - 1);
      minutes = null;
    }
    const recurrence = rule ? this.recurrenceOf(rule, date) : null;

    let { endDate, endTime } = this;
    if (this.time === null) {
      if (!endDate && minutes !== null && minutes < 0) endDate = addDays(date, -minutes - 1);
    } else {
      const length = endTime !== null ? (endTime - this.time + DAY) % DAY : minutes !== null && minutes > 0 ? minutes : DEFAULT_MINUTES;
      endTime = this.time + length;
      endDate = addDays(endDate ?? date, Math.floor(endTime / DAY));
      endTime %= DAY;
    }
    const spansDays = this.time === null && endDate !== null && endDate > date;
    const isEvent = !this.deadline && (this.time !== null || spansDays);
    return {
      kind: isEvent ? "event" : "task",
      date,
      time: this.time === null ? null : clock(this.time),
      endDate,
      endTime: endTime === null ? null : clock(endTime),
      recurrence,
    };
  }

  /** First date the rule falls on, from `from` on. */
  private firstOf(rule: Rule, from: string): string | null {
    const { weekdays, nth, monthDay, yearDate } = rule;
    if (yearDate) return firstDate(from, (d) => d.slice(5) === yearDate);
    if (monthDay) return firstDate(from, (d) => dayOf(d) === monthDay);
    if (nth && weekdays) return firstDate(from, (d) => weekdayOf(d) === weekdays[0] && (nth === -1 ? isLastOfMonth(d) : nthOfMonth(d) === nth));
    if (weekdays) return firstDate(from, (d) => weekdays.includes(weekdayOf(d)));
    return from;
  }

  private recurrenceOf(rule: Rule, date: string): RecurrenceForm {
    const base = defaultRecurrence(date);
    const form: RecurrenceForm = {
      ...base,
      frequency: rule.frequency,
      interval: rule.interval ?? 1,
      weekdays: rule.weekdays ?? base.weekdays,
      monthlyBy: rule.nth ? (rule.nth === -1 ? "last" : "nth") : "date",
      end: this.until ? "until" : this.count ? "count" : "never",
      until: this.until ?? base.until,
      count: this.count ?? base.count,
    };
    // An end before the start would leave nothing to repeat.
    return occurrenceOnOrAfter(buildRule(form, date)!, date, date) ? form : { ...form, end: "never", until: base.until };
  }
}

const SLOVAK_LETTERS = /[áäčďéíĺľňóôŕšťúýž]/i;
/** Short Slovak words that English does not have ("do", "so" and "a" it does). */
const SLOVAK_WORDS = /(?<![\p{L}'’])(?:o|v|vo|s|na|sa|si|pre|od|je|k|ku|pri|cez|za|zo|z)(?!\p{L})/u;

export function parsePhrase(input: string, ctx: PhraseContext): ParsedPhrase {
  const text = input.normalize("NFC").replace(/\s/g, " ");
  const marked = new Phrase(text);
  const marks = readMarks(marked, ctx);
  const slovak = SLOVAK_LETTERS.test(text) || SLOVAK_WORDS.test(marked.text);

  const order = /\p{Script=Cyrillic}/u.test(text) ? [RU, EN, SK] : slovak ? [SK, EN, RU] : [EN, SK, RU];
  let best: { phrase: Phrase; result: ReturnType<LanguageParser["parse"]> } = { phrase: marked, result: null };
  for (const language of order) {
    const phrase = new Phrase(text);
    phrase.text = marked.text;
    const result = new LanguageParser(language, phrase, ctx).parse();
    // "do 10 pushups" is not a Slovak deadline.
    if (language === SK && !phrase.strong && !slovak) continue;
    if (result && phrase.score > best.phrase.score) best = { phrase, result };
  }

  return {
    kind: "task",
    date: null,
    time: null,
    endDate: null,
    endTime: null,
    recurrence: null,
    ...best.result,
    ...marks,
    title: best.phrase.title(),
  };
}
