/**
 * Builds src/data/foodLibrary.txt from foods.txt and the USDA FoodData Central table "SR Legacy"
 * (public domain, https://fdc.nal.usda.gov/download-datasets, the CSV version, unpacked).
 *
 *   node dev/foods/build.mjs <folder with food.csv and food_nutrient.csv>
 *
 * A line of foods.txt: number | source | name ru | name en | name sk | portions | other names to search by
 *  - The number is a part of the food's id. Add new foods with new numbers, never renumber.
 *  - The source is the name in the USDA table, or "=calories,protein,fat,carbs,fiber,sugar,salt" per 100
 *    for foods it does not have. Those are typical values of labels and home recipes.
 *  - Portions are "key:grams". "ml" in front says that the food is measured in ml, "ml*1.04" also gives
 *    the weight of one ml, because the table is per 100 g.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = process.argv[2];
if (!source) throw new Error("Give the folder with the USDA files");

/** Rows of a CSV file where every value is in quotes. */
function* rows(file) {
  for (const line of readFileSync(join(source, file), "utf8").split(/\r?\n/).slice(1)) {
    if (line) yield line.slice(1, -1).split('","').map((v) => v.replaceAll('""', '"'));
  }
}

// Order of the values in the library. Sodium is in mg, salt is 2.5 times as much.
const NUTRIENTS = { 1008: 0, 1003: 1, 1004: 2, 1005: 3, 1079: 4, 2000: 5, 1093: 6 };
const SALT = 2.5 / 1000;

const ids = new Map([...rows("food.csv")].map(([id, , name]) => [name.trim(), id]));
const values = new Map();
for (const [, id, nutrient, amount] of rows("food_nutrient.csv")) {
  const at = NUTRIENTS[nutrient];
  if (at === undefined) continue;
  if (!values.has(id)) values.set(id, Array(7).fill(null));
  values.get(id)[at] = Number(amount) * (at === 6 ? SALT : 1);
}

/** Groups without any fiber. For them a gap in the table means zero. */
const ANIMAL = new Set(["meat", "fish"]);
const round = (value, digits) => Math.round(value * 10 ** digits) / 10 ** digits;

let group = "";
const numbers = new Set();
const result = [];
for (const line of readFileSync(join(here, "foods.txt"), "utf8").split(/\r?\n/)) {
  if (!line) continue;
  if (line.startsWith("#")) {
    group = line.slice(1).trim();
    continue;
  }
  const [number, from, ru, en, sk, portionText, aliases = ""] = line.split("|");
  if (numbers.has(number)) throw new Error(`The number ${number} is used twice`);
  numbers.add(number);

  const own = from.startsWith("=");
  let per100 = own ? from.slice(1).split(",").map(Number) : values.get(ids.get(from));
  if (!per100) throw new Error(`Not in the USDA table: ${from}`);
  if (per100.slice(0, 4).includes(null)) throw new Error(`No calories or macros: ${from}`);

  const portions = portionText.split(" ").filter(Boolean);
  const [unit, density = 1] = portions[0]?.startsWith("ml") ? portions.shift().split("*") : ["g"];
  if (!own) {
    // The table counts fiber as carbs. Labels in Europe do not, and custom foods are typed from labels.
    const [fiber, sugar] = [per100[4] ?? 0, per100[5]];
    const carbs = Math.max(per100[3] - fiber, Math.min(per100[3], sugar ?? 0));
    // Carbs are computed and sugar is measured, so sugar can come out a little higher.
    per100 = per100.with(3, carbs).with(5, sugar === null ? null : Math.min(sugar, Math.max(0, carbs)));
  }
  per100 = per100.map((v, i) => {
    if (v === null) return ANIMAL.has(group) && i < 6 ? 0 : "";
    // The table gets carbs by difference, which can be slightly below zero.
    return round(Math.max(0, v) * Number(density), i === 0 ? 0 : i === 6 ? 2 : 1);
  });
  result.push([number, group, own ? "~" : "", unit, ...per100, ru, en, sk, portions.join(" "), aliases].join("|"));
}
writeFileSync(join(here, "../../src/data/foodLibrary.txt"), `${result.join("\n")}\n`);
console.log(`${result.length} foods`);
