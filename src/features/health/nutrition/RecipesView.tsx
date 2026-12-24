import { useMemo, useState } from "react";
import { CookingPot, Plus, Search, Utensils } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../../app/editors";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { useFoods, useRecipes } from "../../../data/useQuery";
import { recipeValues, type Recipe } from "../../../lib/nutrition";
import { searchByName } from "./foodSearch";
import { RecipeDialog } from "./RecipeDialog";
import { useNutritionText } from "./useNutritionText";

/** The user's recipes with the values of one serving. */
export function RecipesView() {
  const { t } = useTranslation();
  const editors = useEditors();
  const text = useNutritionText();
  const recipes = useRecipes();
  const { byId } = useFoods();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<{ recipe?: Recipe } | null>(null);
  const found = useMemo(() => (query.trim() === "" ? recipes : searchByName(recipes, query)), [recipes, query]);

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {recipes.length > 0 && (
          <div className="relative min-w-52 flex-1">
            <Search size={18} strokeWidth={2.4} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" />
            <input type="search" autoComplete="off" spellCheck={false} aria-label={t("nutrition.findRecipe")} placeholder={t("nutrition.findRecipe")} value={query} onChange={(e) => setQuery(e.target.value)} className="ui-input min-h-10 w-full py-1 pr-3 pl-10" />
          </div>
        )}
        <Button variant="primary" icon={Plus} onClick={() => setOpen({})}>
          {t("nutrition.newRecipe")}
        </Button>
      </div>
      {found.length === 0 ? (
        <EmptyState text={t(recipes.length === 0 ? "nutrition.recipesEmpty" : "nutrition.notFound")} />
      ) : (
        <ul aria-label={t("nutrition.recipes")} className="ui-rows grid grid-cols-1 gap-2 lg:grid-cols-2">
          {found.map((r) => {
            const { perServing, servingWeight } = recipeValues(r, byId);
            return (
              <li key={r.id} className="ui-task-chip flex items-center gap-2 pr-3">
                <button type="button" onClick={() => setOpen({ recipe: r })} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-control py-2.5 pl-4 text-left">
                  <CookingPot size={18} strokeWidth={2.4} aria-hidden="true" className="shrink-0 text-ink-muted" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.name}</span>
                    <span className="block truncate text-xs text-ink-muted tabular-nums">
                      {[t("nutrition.serving", { amount: text.amount(servingWeight) }), text.kcal(perServing.calories), text.macros(perServing)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </button>
                <Button size="sm" icon={Utensils} aria-label={t("nutrition.logNamed", { name: r.name })} onClick={() => editors.logFood({ item: { kind: "recipe", id: r.id } })}>
                  {t("nutrition.log")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {open && <RecipeDialog recipe={open.recipe} onClose={() => setOpen(null)} />}
    </div>
  );
}
