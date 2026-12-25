import { describe, expect, it } from "vitest";
import {
  buildRule,
  continueRuleFrom,
  defaultRecurrence,
  endRuleOn,
  formFromRule,
  isKnownRule,
  nextRepeat,
  occurrenceOnOrAfter,
  occurrencesBetween,
  shiftRule,
  type RecurrenceForm,
} from "./recurrence";

const rule = (start: string, patch: Partial<RecurrenceForm>) => {
  const built = buildRule({ ...defaultRecurrence(start), ...patch }, start)!;
  // Backups with rules that are not known cannot be restored.
  expect(isKnownRule(built)).toBe(true);
  return built;
};
const list = (start: string, r: string, to: string) => occurrencesBetween(r, start, start, to);

describe("buildRule and occurrences", () => {
  it("daily with an interval", () => {
    const r = rule("2026-12-24", { frequency: "daily", interval: 3 });
    expect(r).toBe("FREQ=DAILY;INTERVAL=3");
    expect(list("2026-12-24", r, "2027-01-02")).toEqual(["2026-12-24", "2026-12-27", "2026-12-30", "2027-01-02"]);
  });

  it("every two weeks on selected days", () => {
    const r = rule("2026-12-07", { frequency: "weekly", interval: 2, weekdays: [3, 1] });
    expect(r).toBe("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE");
    expect(list("2026-12-07", r, "2026-12-31")).toEqual(["2026-12-07", "2026-12-09", "2026-12-21", "2026-12-23"]);
  });

  it("monthly on the second Tuesday and on the last Friday", () => {
    const second = rule("2026-12-08", { frequency: "monthly", monthlyBy: "nth" });
    expect(second).toBe("FREQ=MONTHLY;BYDAY=2TU");
    expect(list("2026-12-08", second, "2027-02-28")).toEqual(["2026-12-08", "2027-01-12", "2027-02-09"]);
    const last = rule("2026-12-25", { frequency: "monthly", monthlyBy: "last" });
    expect(list("2026-12-25", last, "2027-02-28")).toEqual(["2026-12-25", "2027-01-29", "2027-02-26"]);
  });

  it("the 31st falls back to the last day of short months", () => {
    const r = rule("2026-12-31", { frequency: "monthly" });
    expect(list("2026-12-31", r, "2027-04-30")).toEqual(["2026-12-31", "2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  });

  it("29 February repeats every year", () => {
    const r = rule("2028-02-29", { frequency: "yearly" });
    expect(list("2028-02-29", r, "2032-12-31")).toEqual(["2028-02-29", "2029-02-28", "2030-02-28", "2031-02-28", "2032-02-29"]);
  });

  it("ends on a date, inclusive, or after a number of times", () => {
    const until = rule("2026-12-24", { frequency: "daily", end: "until", until: "2026-12-26" });
    expect(list("2026-12-24", until, "2027-01-31")).toEqual(["2026-12-24", "2026-12-25", "2026-12-26"]);
    const count = rule("2026-12-24", { frequency: "daily", end: "count", count: 2 });
    expect(list("2026-12-24", count, "2027-01-31")).toEqual(["2026-12-24", "2026-12-25"]);
    expect(occurrenceOnOrAfter(count, "2026-12-24", "2026-12-26")).toBeNull();
  });
});

describe("isKnownRule", () => {
  it("accepts what the app makes for every start day", () => {
    for (let day = 1; day <= 31; day++) {
      const start = `2026-12-${String(day).padStart(2, "0")}`;
      for (const monthlyBy of ["date", "nth", "last"] as const) rule(start, { frequency: "monthly", monthlyBy, interval: 99, end: "count", count: 999 });
      rule(start, { frequency: "yearly", end: "until" });
    }
  });

  it.each(["", "FREQ=SECONDLY", "FREQ=DAILY;INTERVAL=0", "FREQ=DAILY;BYSECOND=1,2,3", "FREQ=DAILY;INTERVAL=-1", "INTERVAL=2", "FREQ=DAILY;constructor=x", "FREQ"])("refuses %j", (text) => {
    expect(isKnownRule(text)).toBe(false);
  });
});

describe("formFromRule", () => {
  it("round-trips every kind of rule", () => {
    const start = "2026-12-08";
    const forms: Partial<RecurrenceForm>[] = [
      { frequency: "daily", interval: 2 },
      { frequency: "weekly", weekdays: [2, 5], end: "count", count: 7 },
      { frequency: "monthly", monthlyBy: "nth", end: "until", until: "2027-06-30" },
      { frequency: "monthly" },
      { frequency: "yearly" },
    ];
    for (const patch of forms) {
      const form = { ...defaultRecurrence(start), ...patch };
      expect(formFromRule(buildRule(form, start), start)).toEqual(form);
    }
  });
});

describe("splitting and moving", () => {
  it("ends a counted rule on a date", () => {
    expect(endRuleOn("FREQ=DAILY;COUNT=5", "2026-12-26")).toBe("FREQ=DAILY;UNTIL=20261226");
  });

  it("keeps the remaining count when continued", () => {
    expect(continueRuleFrom("FREQ=DAILY;COUNT=5", "2026-12-24", "2026-12-26")).toBe("FREQ=DAILY;COUNT=3");
  });

  it("moves weekdays and month days with the start", () => {
    expect(shiftRule("FREQ=WEEKLY;BYDAY=MO,SU", 1, "2026-12-08")).toBe("FREQ=WEEKLY;BYDAY=MO,TU");
    expect(shiftRule("FREQ=WEEKLY;BYDAY=MO", -1, "2026-12-06")).toBe("FREQ=WEEKLY;BYDAY=SU");
    expect(shiftRule("FREQ=MONTHLY;BYMONTHDAY=5;UNTIL=20270105", 2, "2026-12-07")).toBe("FREQ=MONTHLY;UNTIL=20270107;BYMONTHDAY=7");
  });
});

describe("nextRepeat", () => {
  it("skips occurrences missed before today", () => {
    expect(nextRepeat("FREQ=DAILY", "2026-12-20", "2026-12-24")).toEqual({ dueDate: "2026-12-24", rule: "FREQ=DAILY" });
  });

  it("gives the following occurrence when done on time or early", () => {
    expect(nextRepeat("FREQ=WEEKLY;BYDAY=MO", "2026-12-28", "2026-12-24")?.dueDate).toBe("2027-01-04");
  });

  it("counts down and stops", () => {
    expect(nextRepeat("FREQ=DAILY;COUNT=2", "2026-12-24", "2026-12-24")).toEqual({ dueDate: "2026-12-25", rule: "FREQ=DAILY;COUNT=1" });
    expect(nextRepeat("FREQ=DAILY;COUNT=1", "2026-12-25", "2026-12-25")).toBeNull();
  });
});
