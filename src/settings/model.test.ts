import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, settingsFromStored } from "./model";

describe("settingsFromStored", () => {
  it("returns defaults for an empty store", () => {
    expect(settingsFromStored({})).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps valid stored values", () => {
    const s = settingsFromStored({ language: "en", weekStart: 0, timeFormat: "12h" });
    expect(s.language).toBe("en");
    expect(s.weekStart).toBe(0);
    expect(s.timeFormat).toBe("12h");
    expect(s.dateFormat).toBe(DEFAULT_SETTINGS.dateFormat);
  });

  it("replaces invalid values with defaults", () => {
    const s = settingsFromStored({ language: "de", weekStart: 3, dateFormat: 42 });
    expect(s).toEqual(DEFAULT_SETTINGS);
  });
});
