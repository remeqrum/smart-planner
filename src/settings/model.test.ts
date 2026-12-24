import { describe, expect, it } from "vitest";
import { settingsFromStored } from "./model";
import { systemDefaults } from "./systemDefaults";

const DEFAULTS = systemDefaults("ru-RU");

describe("settingsFromStored", () => {
  it("returns defaults for an empty store", () => {
    expect(settingsFromStored({}, DEFAULTS)).toEqual(DEFAULTS);
  });

  it("keeps valid stored values", () => {
    const s = settingsFromStored(
      { language: "en", weekStart: 0, timeFormat: "12h", themeStyle: "bold", themePalette: "ocean", colorMode: "dark", closeToTray: false, autoBackup: false },
      DEFAULTS,
    );
    expect(s).toMatchObject({
      language: "en",
      weekStart: 0,
      timeFormat: "12h",
      dateFormat: DEFAULTS.dateFormat,
      themeStyle: "bold",
      themePalette: "ocean",
      colorMode: "dark",
      closeToTray: false,
      autoBackup: false,
    });
  });

  it("replaces invalid values with defaults", () => {
    const s = settingsFromStored(
      { language: "de", weekStart: 3, dateFormat: 42, themeStyle: "neon", themePalette: "gold", colorMode: "dim", closeToTray: "yes", autoBackup: 1 },
      DEFAULTS,
    );
    expect(s).toEqual(DEFAULTS);
  });
});
