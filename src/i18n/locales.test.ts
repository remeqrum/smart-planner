import { describe, expect, it } from "vitest";
import ru from "./locales/ru";
import en from "./locales/en";

function leafKeys(obj: object, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([key, value]) =>
    typeof value === "object" && value !== null
      ? leafKeys(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}

function leafValues(obj: object): string[] {
  return Object.values(obj).flatMap((v) =>
    typeof v === "object" && v !== null ? leafValues(v) : [String(v)],
  );
}

describe("locales", () => {
  it("ru and en have the same keys", () => {
    expect(leafKeys(en).sort()).toEqual(leafKeys(ru).sort());
  });

  it("have no empty strings", () => {
    for (const value of [...leafValues(ru), ...leafValues(en)]) {
      expect(value.trim()).not.toBe("");
    }
  });
});
