import { useId, useMemo, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button, IconButton } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Field, TextArea, TextInput } from "../../../components/ui/fields";
import { NumberInput } from "../../../components/ui/ParsedInput";
import { newId } from "../../../data/records";
import { recipesRepository } from "../../../data/recipesRepository";
import { useFoods } from "../../../data/useQuery";
import { nutrientsFor, recipeValues, type Recipe } from "../../../lib/nutrition";
import { FoodFormDialog } from "./FoodFormDialog";
import { FoodPicker } from "./FoodPicker";
import { searchLogItems } from "./foodSearch";
import { NutrientList } from "./NutrientList";
import { useNutritionText } from "./useNutritionText";

type Form = Omit<Recipe, "servings" | "ingredients"> & { servings: number | null; ingredients: { id: string; foodId: string; amount: number | null }[] };

const newRecipe = (): Form => ({ id: newId(), name: "", note: "", servings: 1, cookedWeight: null, ingredients: [] });

/** Ingredients of a dish and what comes out of them for 100 g and for one serving. */
export function RecipeDialog({ recipe, onClose }: { recipe?: Recipe; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const text = useNutritionText();
  const { byId } = useFoods();
  const [initial] = useState<Form>(() => recipe ?? newRecipe());
  const [form, setForm] = useState(initial);
  const [picking, setPicking] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const id = useId();
  const update = (patch: Partial<Form>) => setForm({ ...form, ...patch });

  const noName = form.name.trim() === "";
  const filled = form.ingredients.flatMap((i) => (i.amount ? [{ ...i, amount: i.amount }] : []));
  const result: Recipe = { ...form, servings: form.servings || 1, cookedWeight: form.cookedWeight || null, ingredients: filled };
  const values = recipeValues(result, byId);
  const rawWeight = filled.reduce((sum, i) => sum + i.amount, 0);
  const missing = form.ingredients.find((i) => !i.amount);

  const save = async () => {
    if (noName || form.ingredients.length === 0 || missing) {
      setShowErrors(true);
      if (noName) document.getElementById(`${id}-name`)?.focus();
      else if (missing) document.getElementById(`${missing.id}-amount`)?.focus();
      return;
    }
    await recipesRepository.save(result);
    onClose();
  };
  const remove = async (r: Recipe) => {
    await recipesRepository.remove(r.id);
    toast.deleted(t("nutrition.recipeDeleted"), () => recipesRepository.restore(r.id));
    onClose();
  };
  const add = (foodId: string) => {
    const ingredient = { id: newId(), foodId, amount: null };
    update({ ingredients: [...form.ingredients, ingredient] });
    setPicking(false);
    // The field appears with the next render.
    window.setTimeout(() => document.getElementById(`${ingredient.id}-amount`)?.focus());
  };

  return (
    <Dialog
      title={t(recipe ? "nutrition.editRecipe" : "nutrition.newRecipe")}
      width="lg"
      onClose={onClose}
      onSubmit={save}
      dirty={JSON.stringify(form) !== JSON.stringify(initial)}
      footer={
        <>
          {recipe && (
            <Button variant="danger" icon={Trash2} onClick={() => remove(recipe)}>
              {t("common.delete")}
            </Button>
          )}
          <span className="flex-1" />
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary">
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <Field label={t("common.name")} htmlFor={`${id}-name`} error={showErrors && noName ? t("common.nameRequired") : undefined} errorId={`${id}-name-error`}>
          <TextInput id={`${id}-name`} name="recipe-name" autoFocus={!recipe} value={form.name} aria-invalid={showErrors && noName} aria-describedby={showErrors && noName ? `${id}-name-error` : undefined} onChange={(e) => update({ name: e.target.value })} />
        </Field>

        <section className="grid grid-cols-1 gap-2">
          <h3 className="ui-subheading text-sm font-bold">{t("nutrition.ingredients")}</h3>
          {form.ingredients.length === 0 ? (
            <EmptyState text={t("nutrition.ingredientsEmpty")} />
          ) : (
            <ul className="grid grid-cols-1 gap-1.5">
              {form.ingredients.map((i) => {
                const food = byId.get(i.foodId);
                const name = food?.name ?? t("nutrition.unknownFood");
                const unit = t(`nutrition.unitShort.${food?.unit ?? "g"}`);
                return (
                  <li key={i.id} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
                    <span className="shrink-0 text-sm text-ink-muted tabular-nums">{food && i.amount ? text.kcal(nutrientsFor(food.per100, i.amount).calories) : ""}</span>
                    <span className="w-24 shrink-0">
                      <NumberInput
                        id={`${i.id}-amount`}
                        aria-label={t("nutrition.ingredientAmount", { name, unit })}
                        aria-invalid={(showErrors && !i.amount) || undefined}
                        max={100_000}
                        value={i.amount}
                        onChange={(amount) => update({ ingredients: form.ingredients.map((x) => (x.id === i.id ? { ...x, amount } : x)) })}
                      />
                    </span>
                    <span className="w-5 text-sm text-ink-muted">{unit}</span>
                    <IconButton icon={X} label={t("nutrition.removeIngredient", { name })} onClick={() => update({ ingredients: form.ingredients.filter((x) => x.id !== i.id) })} />
                  </li>
                );
              })}
            </ul>
          )}
          {showErrors && (form.ingredients.length === 0 || missing) && (
            <p role="alert" className="text-sm font-semibold text-danger">
              {t(missing ? "nutrition.ingredientAmountRequired" : "nutrition.ingredientRequired")}
            </p>
          )}
          <Button size="sm" icon={Plus} className="justify-self-start" onClick={() => setPicking(true)}>
            {t("nutrition.addIngredient")}
          </Button>
        </section>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("nutrition.cookedWeight")} htmlFor={`${id}-weight`}>
            <NumberInput id={`${id}-weight`} max={100_000} aria-describedby={`${id}-weight-hint`} placeholder={rawWeight > 0 ? text.number(rawWeight) : ""} value={form.cookedWeight} onChange={(cookedWeight) => update({ cookedWeight })} />
            <p id={`${id}-weight-hint`} className="text-sm text-ink-muted">
              {t("nutrition.cookedWeightHint")}
            </p>
          </Field>
          <Field label={t("nutrition.servings")} htmlFor={`${id}-servings`}>
            <NumberInput id={`${id}-servings`} max={200} value={form.servings} onChange={(servings) => update({ servings })} />
          </Field>
        </div>

        {filled.length > 0 && (
          <div className="grid grid-cols-1 gap-3">
            <section>
              <h3 className="ui-subheading mb-1.5 text-sm font-bold">{t("nutrition.serving", { amount: text.amount(values.servingWeight) })}</h3>
              <NutrientList values={values.perServing} />
            </section>
            <section>
              <h3 className="ui-subheading mb-1.5 text-sm font-bold">{t("nutrition.units.g", { n: 100 })}</h3>
              <NutrientList values={values.per100} />
            </section>
          </div>
        )}
        <Field label={t("workouts.note")} htmlFor={`${id}-note`}>
          <TextArea id={`${id}-note`} value={form.note} onChange={(e) => update({ note: e.target.value })} />
        </Field>
        {recipe && <p className="text-sm text-ink-muted">{t("nutrition.recipeHint")}</p>}
      </div>
      {picking && <IngredientPicker onPick={add} onClose={() => setPicking(false)} />}
    </Dialog>
  );
}

function IngredientPicker({ onPick, onClose }: { onPick: (foodId: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const text = useNutritionText();
  const { list } = useFoods();
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const sections = useMemo(
    () => [
      {
        title: t("nutrition.results"),
        items: searchLogItems(list, [], query)
          .slice(0, 60)
          .flatMap((item) => (item.kind === "food" ? [{ item, details: [t(`nutrition.groups.${item.food.group}`), t(`nutrition.per100.${item.food.unit}`, { value: text.kcal(item.food.per100.calories) }), text.macros(item.food.per100)].filter(Boolean).join(" · ") }] : [])),
      },
    ],
    [list, query, t, text],
  );
  return (
    <Dialog
      title={t("nutrition.addIngredient")}
      onClose={onClose}
      footer={
        <Button variant="ghost" icon={Plus} onClick={() => setCreating(true)}>
          {t("nutrition.newFood")}
        </Button>
      }
    >
      <FoodPicker label={t("nutrition.findFoodOnly")} query={query} onQuery={setQuery} sections={sections} empty={t(query.trim() === "" ? "nutrition.typeName" : "nutrition.notFound")} onPick={(item) => onPick(item.id)} />
      {creating && <FoodFormDialog initialName={query.trim()} onSaved={onPick} onClose={() => setCreating(false)} />}
    </Dialog>
  );
}
