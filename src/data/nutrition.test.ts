import { beforeEach, describe, expect, it } from "vitest";
import { createSqliteClient } from "../../dev/sqliteClient";
import { NO_NUTRIENTS, recipeValues, type Recipe } from "../lib/nutrition";
import { bodyRepository } from "./bodyRepository";
import { setDbClient } from "./db";
import { foodLogRepository, type FoodEntry } from "./foodLogRepository";
import { libraryFoodId } from "./foodLibrary";
import { foodsRepository, type FoodInput } from "./foodsRepository";
import { newId } from "./records";
import { recipesRepository } from "./recipesRepository";
import { targetsRepository } from "./targetsRepository";

beforeEach(() => setDbClient(createSqliteClient()));

const input: FoodInput = { name: " Protein bar ", group: "sweets", unit: "g", per100: { ...NO_NUTRIENTS, calories: 380, protein: 30, fat: 12, carbs: 35 } };
const find = async (id: string, language: "ru" | "en" = "en") => (await foodsRepository.list(language)).find((f) => f.id === id)!;
const entry = (patch: Partial<FoodEntry> = {}): FoodEntry => ({ ...NO_NUTRIENTS, id: newId(), date: "2026-12-24", time: "09:00", kind: "food", sourceId: libraryFoodId(1), name: "Apple", amount: 180, unit: "g", portionName: "", portionAmount: null, calories: 94, ...patch });

describe("foods", () => {
  it("lists the library in the language of the app", async () => {
    expect((await find(libraryFoodId(1), "ru")).name).toBe("Яблоко");
    const apple = await find(libraryFoodId(1));
    expect(apple).toMatchObject({ name: "Apple", builtin: true, changed: false, hidden: false, unit: "g" });
    expect(apple.portions).toEqual([{ id: `${apple.id}-piece`, key: "piece", name: "", amount: 180 }]);
    expect(apple.aliases).toContain("Jablko");
  });

  it("keeps custom foods with their portions", async () => {
    const id = newId();
    const bar = { id: newId(), key: null, name: "Bar", amount: 50 };
    await foodsRepository.save(id, input, [bar, { id: newId(), key: null, name: "Box", amount: 600 }]);
    expect(await find(id)).toMatchObject({ name: "Protein bar", builtin: false, per100: { calories: 380, protein: 30, fiber: null } });
    await foodsRepository.save(id, input, [{ ...bar, amount: 55 }]);
    expect((await find(id)).portions).toEqual([{ ...bar, amount: 55 }]);
    await foodsRepository.remove(id);
    expect((await find(id)).deleted).toBe(true);
    await foodsRepository.restore(id);
    expect((await find(id)).deleted).toBe(false);
  });

  it("adds portions to a built-in food without changing it", async () => {
    const id = libraryFoodId(1);
    const apple = await find(id);
    await foodsRepository.save(id, null, [...apple.portions, { id: newId(), key: null, name: "Small one", amount: 120 }]);
    const after = await find(id, "ru");
    expect(after).toMatchObject({ name: "Яблоко", changed: false });
    expect(after.portions.map((p) => p.amount)).toEqual([180, 120]);
  });

  it("keeps the name of a built-in food in both languages when only its values change", async () => {
    const id = libraryFoodId(1);
    const apple = await find(id, "ru");
    await foodsRepository.save(id, { ...apple, per100: { ...apple.per100, calories: 60 } }, []);
    expect(await find(id, "en")).toMatchObject({ name: "Apple", changed: true, per100: { calories: 60 } });
    expect((await find(id, "ru")).name).toBe(apple.name);
  });

  it("changes, hides and resets a built-in food", async () => {
    const id = libraryFoodId(1);
    await foodsRepository.save(id, input, []);
    expect(await find(id)).toMatchObject({ name: "Protein bar", changed: true, builtin: true });
    await foodsRepository.setHidden(await find(id), true);
    expect(await find(id)).toMatchObject({ name: "Protein bar", hidden: true });
    await foodsRepository.reset(await find(id));
    expect(await find(id)).toMatchObject({ name: "Apple", changed: false, hidden: true, per100: { calories: 52 } });
    await foodsRepository.setHidden(await find(id), false);
    expect((await find(id)).hidden).toBe(false);
  });
});

describe("recipes and the log", () => {
  it("does not change what was logged when the recipe changes", async () => {
    const recipe: Recipe = { id: newId(), name: "Salad", note: "", servings: 2, cookedWeight: null, ingredients: [{ id: newId(), foodId: libraryFoodId(1), amount: 200 }, { id: newId(), foodId: libraryFoodId(4), amount: 100 }] };
    await recipesRepository.save(recipe);
    expect(await recipesRepository.list()).toEqual([recipe]);
    const foods = new Map((await foodsRepository.list("en")).map((f) => [f.id, f]));
    const values = recipeValues(recipe, foods).perServing;
    await foodLogRepository.saveEntry(entry({ kind: "recipe", sourceId: recipe.id, name: "Salad", amount: 150, ...values }));

    await recipesRepository.save({ ...recipe, ingredients: recipe.ingredients.slice(0, 1), servings: 1 });
    expect((await recipesRepository.list())[0].ingredients).toHaveLength(1);
    const [logged] = await foodLogRepository.listEntries("2026-12-24", "2026-12-24");
    expect(logged.calories).toBeCloseTo(values.calories);

    await recipesRepository.remove(recipe.id);
    expect(await recipesRepository.list()).toEqual([]);
    await recipesRepository.restore(recipe.id);
    expect((await recipesRepository.list())[0].ingredients).toHaveLength(1);
  });

  it("copies, removes and restores entries", async () => {
    const e = entry({ portionName: "piece", portionAmount: 180 });
    await foodLogRepository.saveEntry(e);
    await foodLogRepository.copyEntry(e, "2026-12-25", "10:30");
    const all = await foodLogRepository.listEntries("2026-12-01", "2026-12-31");
    expect(all.map((x) => [x.date, x.time, x.calories, x.portionName])).toEqual([["2026-12-24", "09:00", 94, "piece"], ["2026-12-25", "10:30", 94, "piece"]]);
    await foodLogRepository.removeEntry(e.id);
    expect(await foodLogRepository.listEntries("2026-12-24", "2026-12-24")).toEqual([]);
    await foodLogRepository.restoreEntry(e.id);
    expect(await foodLogRepository.listEntries("2026-12-24", "2026-12-24")).toHaveLength(1);
  });

  it("lists each eaten thing once with its latest amount", async () => {
    await foodLogRepository.saveEntry(entry({ amount: 100 }));
    await foodLogRepository.saveEntry(entry({ time: "20:00", amount: 250 }));
    await foodLogRepository.saveEntry(entry({ kind: "quick", sourceId: null, name: "Lunch", amount: null, calories: 700, date: "2026-12-23" }));
    await foodLogRepository.saveEntry(entry({ kind: "quick", sourceId: null, name: "", amount: null, calories: 300 }));
    await foodLogRepository.saveEntry(entry({ name: "Old", sourceId: "old", date: "2026-01-01" }));
    const used = await foodLogRepository.listUsed("2026-10-01");
    expect(used.map((u) => [u.name, u.uses, u.amount])).toEqual([["Apple", 2, 250], ["Lunch", 1, null]]);
  });

  it("keeps water and activities", async () => {
    const water = { id: newId(), date: "2026-12-24", time: "08:00", amount: 250 };
    await foodLogRepository.saveWater(water);
    expect(await foodLogRepository.listWater("2026-12-24", "2026-12-24")).toEqual([water]);
    await foodLogRepository.removeWater(water.id);
    expect(await foodLogRepository.listWater("2026-12-24", "2026-12-24")).toEqual([]);

    const type = { id: newId(), name: "Fishing", met: 3 };
    await foodLogRepository.saveActivityType(type);
    const activity = { id: newId(), date: "2026-12-24", time: "12:00", typeId: type.id, minutes: 60, calories: 160, note: "" };
    await foodLogRepository.saveActivity(activity);
    await foodLogRepository.removeActivityType(type.id);
    expect(await foodLogRepository.listActivityTypes()).toEqual([{ ...type, deleted: true }]);
    expect(await foodLogRepository.listActivities("2026-12-24", "2026-12-24")).toEqual([activity]);
  });
});

describe("profile and targets", () => {
  const profile = { sex: "female", birthDate: "1996-05-10", height: 165, activity: "sitting", goal: "lose", pace: 0.5 } as const;
  const values = { ...NO_NUTRIENTS, calories: 1800, protein: 100, water: 2000 };

  it("keeps one profile", async () => {
    expect(await targetsRepository.getProfile()).toBeNull();
    await targetsRepository.saveProfile(profile);
    await targetsRepository.setDeclined("2026-12-20");
    await targetsRepository.saveProfile({ ...profile, height: 166 });
    expect(await targetsRepository.getProfile()).toEqual({ ...profile, height: 166, declinedDate: "2026-12-20" });
  });

  it("takes the last measured height", async () => {
    await targetsRepository.saveProfile(profile);
    await bodyRepository.saveMeasurements("2026-12-20", [{ type: "height", value: 168 }]);
    await bodyRepository.saveMeasurements("2026-12-01", [{ type: "height", value: 167 }]);
    expect((await targetsRepository.getProfile())?.height).toBe(168);
    for (const m of await bodyRepository.listMeasurements()) await bodyRepository.removeMeasurement(m.id);
    expect((await targetsRepository.getProfile())?.height).toBe(165);
  });

  it("keeps the history, one target per day", async () => {
    await targetsRepository.saveTarget("2026-12-10", values, "profile");
    await targetsRepository.saveTarget("2026-12-01", { ...values, calories: 2000 }, "profile");
    await targetsRepository.saveTarget("2026-12-10", { ...values, calories: 1700 }, "manual");
    const list = await targetsRepository.listTargets();
    expect(list.map((x) => [x.startDate, x.calories, x.source])).toEqual([["2026-12-01", 2000, "profile"], ["2026-12-10", 1700, "manual"]]);
    await targetsRepository.removeTarget(list[1].id);
    expect(await targetsRepository.listTargets()).toHaveLength(1);
    // The day can get a target again.
    await targetsRepository.saveTarget("2026-12-10", values, "adaptive");
    expect((await targetsRepository.listTargets()).at(-1)).toMatchObject({ calories: 1800, source: "adaptive" });
  });
});
