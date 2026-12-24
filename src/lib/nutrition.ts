/** Foods, recipes, daily targets and the safety rules around them. Values are in kcal, grams and ml. */

export const MACROS = ["protein", "fat", "carbs"] as const;
/** Everything besides calories, in the order of the screens. */
export const NUTRIENTS = [...MACROS, "fiber", "sugar", "salt"] as const;
export type Nutrient = (typeof NUTRIENTS)[number];

/** Null means that the value is not known. */
export type Nutrients = { calories: number } & Record<Nutrient, number | null>;

export const FOOD_GROUPS = ["fruit", "vegetables", "grains", "bread", "meat", "fish", "dairy", "legumes", "nuts", "fats", "sweets", "drinks", "sauces", "dishes", "other"] as const;
export type FoodGroup = (typeof FOOD_GROUPS)[number];

/** Portions of the built-in foods. */
export const PORTION_KEYS = ["piece", "slice", "serving", "tsp", "tbsp", "glass", "cup", "bowl", "handful", "leaf", "clove", "square", "can", "bottle", "pack", "shot"] as const;
export type PortionKey = (typeof PORTION_KEYS)[number];

export type FoodUnit = "g" | "ml";

export const NO_NUTRIENTS: Nutrients = { calories: 0, protein: null, fat: null, carbs: null, fiber: null, sugar: null, salt: null };

export function mapNutrients(value: (key: "calories" | Nutrient) => number | null): Nutrients {
  const result: Nutrients = { ...NO_NUTRIENTS, calories: value("calories") ?? 0 };
  for (const key of NUTRIENTS) result[key] = value(key);
  return result;
}

export function scaleNutrients(values: Nutrients, factor: number): Nutrients {
  return mapNutrients((key) => (values[key] === null ? null : values[key] * factor));
}

/** Values of an amount in g or ml. */
export const nutrientsFor = (per100: Nutrients, amount: number) => scaleNutrients(per100, amount / 100);

/** Unknown values count as nothing; the sum is only unknown when no part of it is known. */
export function sumNutrients(list: Nutrients[]): Nutrients {
  return mapNutrients((key) => {
    const known = list.flatMap((n) => n[key] ?? []);
    return known.length === 0 && list.length > 0 ? null : known.reduce((a, b) => a + b, 0);
  });
}

/** Calories without all three macros: the totals of protein, fat and carbs are too low then. */
export const lacksMacros = (values: Nutrients) => values.calories > 0 && MACROS.some((m) => values[m] === null);

/** Calories the macros give, to notice a typing mistake on a label. */
export const energyOf = (values: Nutrients) => (values.protein ?? 0) * 4 + (values.carbs ?? 0) * 4 + (values.fat ?? 0) * 9 + (values.fiber ?? 0) * 2;

export interface RecipeIngredient {
  id: string;
  foodId: string;
  /** g or ml. A ml counts as a gram of the weight. */
  amount: number;
}

export interface Recipe {
  id: string;
  name: string;
  note: string;
  servings: number;
  /** Grams, null when it was not weighed: the sum of the ingredients then. */
  cookedWeight: number | null;
  ingredients: RecipeIngredient[];
}

export interface RecipeValues {
  total: Nutrients;
  per100: Nutrients;
  perServing: Nutrients;
  /** Weight of the whole dish and of one serving, in g. */
  weight: number;
  servingWeight: number;
}

export function recipeValues(recipe: Pick<Recipe, "servings" | "cookedWeight" | "ingredients">, foods: Map<string, { per100: Nutrients }>): RecipeValues {
  const total = sumNutrients(recipe.ingredients.map((i) => nutrientsFor(foods.get(i.foodId)?.per100 ?? NO_NUTRIENTS, i.amount)));
  const weight = recipe.cookedWeight || recipe.ingredients.reduce((sum, i) => sum + i.amount, 0);
  const servings = recipe.servings || 1;
  return {
    total,
    per100: scaleNutrients(total, weight > 0 ? 100 / weight : 0),
    perServing: scaleNutrients(total, 1 / servings),
    weight,
    servingWeight: weight / servings,
  };
}

export const SEXES = ["male", "female"] as const;
export const ACTIVITY_LEVELS = ["sitting", "light", "standing", "physical"] as const;
export const GOALS = ["lose", "maintain", "gain"] as const;
export type Sex = (typeof SEXES)[number];
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number];
export type Goal = (typeof GOALS)[number];

/** Kilograms a week. */
export const PACES = { lose: [0.25, 0.5, 0.75, 1], maintain: [0], gain: [0.1, 0.25, 0.5] } as const satisfies Record<Goal, readonly number[]>;
export const DEFAULT_PACE: Record<Goal, number> = { lose: 0.5, maintain: 0, gain: 0.25 };

/** Lower than the usual factors: those include training, which is counted separately here. */
const ACTIVITY_FACTORS: Record<ActivityLevel, number> = { sitting: 1.2, light: 1.35, standing: 1.5, physical: 1.7 };

/** Heights that are not a typing mistake, cm. */
export const HEIGHT_LIMITS = { min: 100, max: 250 };
export const isHeight = (cm: number) => cm >= HEIGHT_LIMITS.min && cm <= HEIGHT_LIMITS.max;

export interface NutritionProfile {
  sex: Sex;
  birthDate: string;
  /** cm */
  height: number;
  /** Everyday activity without workouts. */
  activity: ActivityLevel;
  goal: Goal;
  /** kg a week, not negative. */
  pace: number;
}

/** What to eat in a day. Null means that there is no target for it. */
export type TargetValues = Nutrients & { water: number | null };

/** Why the calories differ from what the goal and the pace would give. */
export type TargetLimit = "bmr" | "deficit" | "underweight" | "minor";

export const KCAL_PER_KG = 7700;
const MAX_DEFICIT = 0.25;
const UNDERWEIGHT_BMI = 18.5;
const ADULT = 18;

export function ageOn(birthDate: string, date: string): number {
  const years = Number(date.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return date.slice(5) < birthDate.slice(5) ? years - 1 : years;
}

/** Mifflin-St Jeor, kcal a day at rest. */
export function basalRate(profile: Pick<NutritionProfile, "sex" | "birthDate" | "height">, weight: number, today: string): number {
  return 10 * weight + 6.25 * profile.height - 5 * ageOn(profile.birthDate, today) + (profile.sex === "male" ? 5 : -161);
}

/** Expenditure of a day without workouts. */
export const baseExpenditure = (profile: NutritionProfile, weight: number, today: string) => basalRate(profile, weight, today) * ACTIVITY_FACTORS[profile.activity];

const bmi = (weight: number, height: number) => weight / (height / 100) ** 2;
const roundTo = (value: number, step: number) => Math.round(value / step) * step;

/** Rounded up: a limit must not be passed because of rounding. */
const calorieFloor = (value: number) => Math.ceil(value / 10) * 10;

/** Calories for the goal, never below the basal rate and never a deficit that is too big. */
export function goalCalories(profile: NutritionProfile, weight: number, expenditure: number, today: string): { calories: number; limit: TargetLimit | null } {
  const { goal } = profile;
  const noDeficit = goal !== "lose" ? null : ageOn(profile.birthDate, today) < ADULT ? "minor" : bmi(weight, profile.height) < UNDERWEIGHT_BMI ? "underweight" : null;
  const change = goal === "maintain" || noDeficit ? 0 : ((goal === "gain" ? 1 : -1) * profile.pace * KCAL_PER_KG) / 7;
  const wanted = roundTo(expenditure + change, 10);
  const bmr = calorieFloor(basalRate(profile, weight, today));
  const deficit = calorieFloor(expenditure * (1 - MAX_DEFICIT));
  if (wanted >= bmr && wanted >= deficit) return { calories: wanted, limit: noDeficit };
  return bmr >= deficit ? { calories: bmr, limit: "bmr" } : { calories: deficit, limit: "deficit" };
}

/** Which limits a target the user typed goes below. */
export function calorieWarnings(calories: number, bmr: number, expenditure: number): ("bmr" | "deficit")[] {
  // Suggested values are rounded, so they never cause a warning themselves.
  return [...(calories < bmr ? (["bmr"] as const) : []), ...(calories < expenditure * (1 - MAX_DEFICIT) ? (["deficit"] as const) : [])];
}

/** Grams for a kg of body weight. More of it protects the muscles in a deficit. */
const PROTEIN_PER_KG: Record<Goal, number> = { lose: 1.8, maintain: 1.4, gain: 1.8 };
/** Protein is counted for the weight at this BMI at most, fat tissue does not need it. */
const PROTEIN_MAX_BMI = 27;
const FAT_SHARE = 0.3;
const FIBER_PER_1000 = 14;
/** 90 g of all sugars for 2000 kcal, the reference intake of the labels in the EU. */
const SUGAR_SHARE = 0.18;
const SALT_LIMIT = 5;
const WATER_PER_KG = 33;

const carbsLeft = (calories: number, protein: number, fat: number) => Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));

export interface CalculatedTargets {
  values: TargetValues;
  bmr: number;
  expenditure: number;
  limit: TargetLimit | null;
}

/** Targets from the profile and the weight in kg. */
export function calculateTargets(profile: NutritionProfile, weight: number, today: string): CalculatedTargets {
  const expenditure = baseExpenditure(profile, weight, today);
  const { calories, limit } = goalCalories(profile, weight, expenditure, today);
  const protein = Math.round(Math.min(weight, PROTEIN_MAX_BMI * (profile.height / 100) ** 2) * PROTEIN_PER_KG[profile.goal]);
  const fat = Math.round((calories * FAT_SHARE) / 9);
  return {
    values: {
      calories,
      protein,
      fat,
      carbs: carbsLeft(calories, protein, fat),
      fiber: Math.round((calories * FIBER_PER_1000) / 1000),
      sugar: Math.round((calories * SUGAR_SHARE) / 4),
      salt: SALT_LIMIT,
      water: roundTo(weight * WATER_PER_KG, 50),
    },
    bmr: basalRate(profile, weight, today),
    expenditure,
    limit,
  };
}

/** The same targets for other calories: protein stays, fat keeps its share and carbs take the rest. */
export function withCalories(target: TargetValues, calories: number): TargetValues {
  const factor = target.calories > 0 ? calories / target.calories : 1;
  const scaled = (value: number | null) => (value === null ? null : Math.round(value * factor));
  const fat = scaled(target.fat);
  return {
    ...target,
    calories,
    fat,
    carbs: target.carbs === null ? null : target.protein === null || fat === null ? scaled(target.carbs) : carbsLeft(calories, target.protein, fat),
    fiber: scaled(target.fiber),
    sugar: scaled(target.sugar),
  };
}
