import type { Recipe, RecipeIngredient } from "../lib/nutrition";
import { notifyChange } from "./changes";
import { getDb, type DbStatement } from "./db";
import { groupBy, putRow, removeOthers, setDeleted } from "./statements";

async function run(...statements: DbStatement[]): Promise<void> {
  const db = await getDb();
  await db.transaction(statements);
  notifyChange("recipes");
}

export const recipesRepository = {
  async list(): Promise<Recipe[]> {
    const db = await getDb();
    const [recipes, ingredients] = await Promise.all([
      db.select<Omit<Recipe, "ingredients">>("SELECT id, name, note, servings, cooked_weight AS cookedWeight FROM recipes WHERE deleted_at IS NULL"),
      db.select<RecipeIngredient & { recipeId: string }>("SELECT id, recipe_id AS recipeId, food_id AS foodId, amount FROM recipe_ingredients WHERE deleted_at IS NULL ORDER BY sort_order"),
    ]);
    const byRecipe = groupBy(ingredients, "recipeId");
    return recipes.map((r) => ({ ...r, ingredients: (byRecipe.get(r.id) ?? []).map(({ id, foodId, amount }) => ({ id, foodId, amount })) })).sort((a, b) => a.name.localeCompare(b.name));
  },

  /** What was eaten before keeps the values it was logged with. */
  async save(recipe: Recipe): Promise<void> {
    await run(
      putRow("recipes", { id: recipe.id, name: recipe.name.trim(), note: recipe.note.trim(), servings: recipe.servings, cooked_weight: recipe.cookedWeight }),
      ...recipe.ingredients.map((i, order) => putRow("recipe_ingredients", { id: i.id, recipe_id: recipe.id, food_id: i.foodId, amount: i.amount, sort_order: order })),
      removeOthers("recipe_ingredients", "recipe_id", recipe.id, recipe.ingredients.map((i) => i.id)),
    );
  },

  remove: (id: string) => run(setDeleted("recipes", [id], true)),
  restore: (id: string) => run(setDeleted("recipes", [id], false)),
};
