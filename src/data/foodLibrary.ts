import { FOOD_GROUPS, NO_NUTRIENTS, PORTION_KEYS, type FoodGroup, type FoodUnit, type Nutrients, type PortionKey } from "../lib/nutrition";

export interface LibraryFood {
  id: string;
  group: FoodGroup;
  /** Not from the USDA table: typical values of labels and home recipes. */
  approximate: boolean;
  unit: FoodUnit;
  per100: Nutrients;
  name: { ru: string; en: string; sk: string };
  portions: { key: PortionKey; amount: number }[];
  aliases: string;
}

export const libraryFoodId = (number: number | string) => `f00d0000-0000-4000-8000-${String(number).padStart(12, "0")}`;

function parseLine(line: string): LibraryFood {
  const [number, group, approximate, unit, calories, protein, fat, carbs, fiber, sugar, salt, ru, en, sk, portions, aliases] = line.split("|");
  const value = (text: string) => (text === "" ? null : Number(text));
  return {
    id: libraryFoodId(number),
    group: FOOD_GROUPS.find((g) => g === group) ?? "other",
    approximate: approximate === "~",
    unit: unit === "ml" ? "ml" : "g",
    per100: { ...NO_NUTRIENTS, calories: Number(calories), protein: value(protein), fat: value(fat), carbs: value(carbs), fiber: value(fiber), sugar: value(sugar), salt: value(salt) },
    name: { ru, en, sk },
    portions: portions
      .split(" ")
      .filter(Boolean)
      .flatMap((p) => {
        const [name, amount] = p.split(":");
        const key = PORTION_KEYS.find((k) => k === name);
        return key ? [{ key, amount: Number(amount) }] : [];
      }),
    aliases,
  };
}

let library: Promise<LibraryFood[]> | null = null;

/** The built-in foods. The text is made by dev/foods/build.mjs and is only loaded when it is needed. */
export function loadFoodLibrary(): Promise<LibraryFood[]> {
  library ??= import("./foodLibrary.txt?raw").then(({ default: text }) => text.trim().split(/\r?\n/).map(parseLine));
  return library;
}
