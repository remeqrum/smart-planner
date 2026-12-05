import { describe, expect, it } from "vitest";
import { systemDefaults } from "./systemDefaults";

describe("systemDefaults", () => {
  it("fits a Russian system", () => {
    const s = systemDefaults("ru-RU");
    expect(s).toMatchObject({ language: "ru", weekStart: 1, timeFormat: "24h", dateFormat: "DD.MM.YYYY" });
  });

  it("fits a US system", () => {
    const s = systemDefaults("en-US");
    expect(s).toMatchObject({ language: "en", weekStart: 0, timeFormat: "12h", dateFormat: "MM/DD/YYYY" });
  });

  it("fits a Slovak system with English UI", () => {
    const s = systemDefaults("sk-SK");
    expect(s).toMatchObject({ language: "en", weekStart: 1, timeFormat: "24h", dateFormat: "DD.MM.YYYY" });
  });

  it("uses year-first dates where the locale does", () => {
    expect(systemDefaults("ja-JP").dateFormat).toBe("YYYY-MM-DD");
  });

  it("follows the system color mode by default", () => {
    expect(systemDefaults("en-GB").colorMode).toBe("system");
  });
});
