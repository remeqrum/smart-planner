import { useId, useMemo, useRef, useState } from "react";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field, Select, TextInput } from "../../../components/ui/fields";
import { NumberInput } from "../../../components/ui/ParsedInput";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { foodLogRepository, type FoodEntry, type UsedFood } from "../../../data/foodLogRepository";
import { newId } from "../../../data/records";
import { useFoods, useQuery, useRecipes } from "../../../data/useQuery";
import { MACROS, NO_NUTRIENTS, nutrientsFor, type Nutrients } from "../../../lib/nutrition";
import { addDays, todayDate } from "../../../lib/time";
import { FoodFormDialog } from "./FoodFormDialog";
import { FoodPicker, type PickerSection } from "./FoodPicker";
import { searchLogItems, type LogItem } from "./foodSearch";
import { amountOf, quantityOf, sourceOfEntry, sourceOfFood, sourceOfRecipe, type LogSource, type Quantity } from "./logSource";
import { MomentFields, momentOn, type Moment } from "./MomentFields";
import { NutrientList } from "./NutrientList";
import { useNutritionText } from "./useNutritionText";

export interface FoodLogDraft {
  /** Today when it is not given. */
  date?: string;
  /** An entry to change. */
  entry?: FoodEntry;
  /** Something that is already chosen. */
  item?: { kind: "food" | "recipe"; id: string };
}

type Step = { kind: "choose" } | { kind: "quick" } | { kind: "amount"; item: { kind: "food" | "recipe"; id: string } };

interface QuickForm {
  name: string;
  calories: number | null;
  protein: number | null;
  fat: number | null;
  carbs: number | null;
}

const EMPTY_QUICK: QuickForm = { name: "", calories: null, protein: null, fat: null, carbs: null };
const quickOf = (e: FoodEntry | UsedFood): QuickForm => ({ name: e.name, calories: e.calories, protein: e.protein, fat: e.fat, carbs: e.carbs });

const NO_USED: UsedFood[] = [];
/** How far back "recent" and "frequent" look, and how many of them are shown. */
const USED_DAYS = 90;
const SHORT_LIST = 8;
const MAX_RESULTS = 60;

/** Adds something to the food log, or changes an entry. */
export function LogFoodDialog({ draft, onClose }: { draft: FoodLogDraft; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const text = useNutritionText();
  const { entry } = draft;
  const foods = useFoods();
  const recipes = useRecipes();
  const used = useQuery(() => foodLogRepository.listUsed(addDays(todayDate(), -USED_DAYS)), NO_USED, ["foodLog"]);
  const [step, setStep] = useState<Step>(() => {
    if (entry) return entry.kind === "quick" ? { kind: "quick" } : { kind: "amount", item: { kind: entry.kind, id: entry.sourceId ?? "" } };
    return draft.item ? { kind: "amount", item: draft.item } : { kind: "choose" };
  });
  const [query, setQuery] = useState("");
  const [initialMoment] = useState<Moment>(() => (entry ? { date: entry.date, time: entry.time } : momentOn(draft.date)));
  const [moment, setMoment] = useState(initialMoment);
  // Null until it is touched: the last quantity is used then.
  const [quantity, setQuantity] = useState<Quantity | null>(null);
  const [quick, setQuick] = useState<QuickForm>(entry?.kind === "quick" ? quickOf(entry) : EMPTY_QUICK);
  const [showErrors, setShowErrors] = useState(false);
  const [creating, setCreating] = useState(false);
  const id = useId();

  const source = useMemo((): LogSource | null => {
    if (step.kind !== "amount") return null;
    const { kind, id } = step.item;
    const food = kind === "food" ? foods.byId.get(id) : undefined;
    const recipe = kind === "recipe" ? recipes.find((r) => r.id === id) : undefined;
    const current = food ? sourceOfFood(food) : recipe ? sourceOfRecipe(recipe, foods.byId) : null;
    return entry ? sourceOfEntry(entry, current) : current;
  }, [step, foods, recipes, entry]);
  const last = step.kind === "amount" ? (entry ?? used.find((u) => u.kind === step.item.kind && u.sourceId === step.item.id)) : undefined;
  const chosen = source && (quantity ?? quantityOf(last, source));
  const amount = source && chosen ? amountOf(chosen, source) : 0;

  const uses = useMemo(() => new Map(used.flatMap((u) => (u.sourceId ? [[u.sourceId, u.uses] as const] : []))), [used]);
  const sections = useMemo((): PickerSection[] => {
    const details = (item: LogItem): string => {
      if (item.kind === "quick") return [t("nutrition.quick"), text.kcal(item.last.calories), text.macros(item.last)].filter(Boolean).join(" · ");
      const { per100, unit } = item.kind === "food" ? item.food : sourceOfRecipe(item.recipe, foods.byId);
      return [t(item.kind === "food" ? `nutrition.groups.${item.food.group}` : "nutrition.recipe"), t(`nutrition.per100.${unit}`, { value: text.kcal(per100.calories) }), text.macros(per100)].filter(Boolean).join(" · ");
    };
    if (query.trim() !== "") {
      return [{ title: t("nutrition.results"), items: searchLogItems(foods.list, recipes, query, uses).slice(0, MAX_RESULTS).map((item) => ({ item, details: details(item) })) }];
    }
    const itemOf = (u: UsedFood): LogItem[] => {
      if (u.kind === "quick") return [{ kind: "quick", id: u.id, name: u.name, last: u }];
      const food = u.kind === "food" ? foods.byId.get(u.sourceId ?? "") : undefined;
      if (food && !food.deleted && !food.hidden) return [{ kind: "food", id: food.id, name: food.name, food }];
      const recipe = u.kind === "recipe" ? recipes.find((r) => r.id === u.sourceId) : undefined;
      return recipe ? [{ kind: "recipe", id: recipe.id, name: recipe.name, recipe }] : [];
    };
    const listed = used.flatMap((u) => itemOf(u).map((item) => ({ item, uses: u.uses, details: item.kind === "quick" ? details(item) : `${text.entryAmount(u)} · ${text.kcal(u.calories)}` })));
    const recent = listed.slice(0, SHORT_LIST);
    const shown = new Set(recent.map((r) => r.item.id));
    // What is both recent and frequent is already in sight.
    const frequent = listed.filter((x) => x.uses > 1 && !shown.has(x.item.id)).sort((a, b) => b.uses - a.uses);
    return [
      { title: t("nutrition.recent"), items: recent },
      { title: t("nutrition.frequent"), items: frequent.slice(0, SHORT_LIST) },
    ];
  }, [query, foods, recipes, used, uses, t, text]);

  const pick = (item: LogItem) => {
    if (item.kind === "quick") {
      setQuick(quickOf(item.last));
      setStep({ kind: "quick" });
    } else {
      setQuantity(null);
      setStep({ kind: "amount", item: { kind: item.kind, id: item.id } });
    }
  };

  /** Null when something is missing. */
  const build = (): FoodEntry | null => {
    const base = { id: entry?.id ?? newId(), ...moment };
    if (step.kind === "quick") {
      if (!quick.calories) return null;
      const { name, calories, ...macros } = quick;
      return { ...NO_NUTRIENTS, ...entry, ...base, ...macros, calories, kind: "quick", sourceId: null, name, amount: null, unit: "g", portionName: "", portionAmount: null };
    }
    if (!source || !chosen || amount <= 0) return null;
    const portion = chosen.portion < 0 ? null : source.portions[chosen.portion];
    return { ...nutrientsFor(source.per100, amount), ...base, kind: source.kind, sourceId: source.id || null, name: source.name, amount, unit: source.unit, portionName: portion?.name ?? "", portionAmount: portion?.amount ?? null };
  };

  // Both buttons submit the form: it checks the fields and does not save twice.
  const another = useRef(false);
  const save = async () => {
    const stay = another.current;
    if (step.kind === "choose") return;
    const next = build();
    if (!next) {
      setShowErrors(true);
      document.getElementById(step.kind === "quick" ? `${id}-calories` : `${id}-count`)?.focus();
      return;
    }
    await foodLogRepository.saveEntry(next);
    if (!stay) return onClose();
    toast.show({ message: t("nutrition.added", { name: text.entryName(next), value: text.kcal(next.calories) }) });
    setStep({ kind: "choose" });
    setQuery("");
    setQuick(EMPTY_QUICK);
    setQuantity(null);
    setShowErrors(false);
  };

  const remove = async (e: FoodEntry) => {
    await foodLogRepository.removeEntry(e.id);
    toast.deleted(t("nutrition.entryDeleted"), () => foodLogRepository.restoreEntry(e.id));
    onClose();
  };

  const back = () => {
    setStep({ kind: "choose" });
    setQuantity(null);
    setShowErrors(false);
  };

  const quickChanged = JSON.stringify(quick) !== JSON.stringify(entry ? quickOf(entry) : EMPTY_QUICK);
  // A picked food alone is quickly picked again, what was typed is not.
  const dirty = moment.date !== initialMoment.date || moment.time !== initialMoment.time || quickChanged || quantity !== null;
  const title = entry ? t("nutrition.editEntry") : t("nutrition.addFood");
  const countError = showErrors && step.kind === "amount" && amount <= 0;
  const caloriesError = showErrors && step.kind === "quick" && !quick.calories;

  return (
    <Dialog
      title={title}
      width="lg"
      onClose={onClose}
      onSubmit={save}
      dirty={dirty}
      footer={
        <>
          {entry ? (
            <Button variant="danger" icon={Trash2} onClick={() => remove(entry)}>
              {t("common.delete")}
            </Button>
          ) : step.kind === "choose" ? (
            <Button variant="ghost" icon={Plus} onClick={() => setCreating(true)}>
              {t("nutrition.newFood")}
            </Button>
          ) : (
            <Button variant="ghost" icon={ArrowLeft} onClick={back}>
              {t("nutrition.chooseOther")}
            </Button>
          )}
          <span className="flex-1" />
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          {!entry && step.kind !== "choose" && (
            <Button
              onClick={(e) => {
                another.current = true;
                e.currentTarget.form?.requestSubmit();
                another.current = false;
              }}
            >
              {t("nutrition.saveAndMore")}
            </Button>
          )}
          {step.kind !== "choose" && (
            <Button type="submit" variant="primary">
              {t(entry ? "common.save" : "common.add")}
            </Button>
          )}
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        {!entry && step.kind !== "amount" && (
          <SegmentedControl
            size="sm"
            label={t("nutrition.addFood")}
            value={step.kind}
            onChange={(kind) => setStep({ kind })}
            options={[
              { value: "choose", label: t("nutrition.fromList") },
              { value: "quick", label: t("nutrition.quickEntry") },
            ]}
          />
        )}

        {step.kind === "choose" && (
          <FoodPicker label={t("nutrition.findFood")} query={query} onQuery={setQuery} sections={sections} empty={t(query.trim() === "" ? "nutrition.nothingYet" : "nutrition.notFound")} onPick={pick} />
        )}

        {step.kind === "amount" && source && chosen && (
          <>
            <h3 className="ui-heading text-lg">{source.name}</h3>
            <div className="grid grid-cols-[7rem_1fr] gap-4">
              <Field label={t("nutrition.count")} htmlFor={`${id}-count`} error={countError ? t("nutrition.countRequired") : undefined} errorId={`${id}-count-error`}>
                <NumberInput
                  key={`${source.id}-count`}
                  id={`${id}-count`}
                  autoFocus
                  onFocus={(e) => e.target.select()}
                  max={20_000}
                  value={chosen.count}
                  aria-invalid={countError || undefined}
                  aria-describedby={countError ? `${id}-count-error` : undefined}
                  onChange={(count) => setQuantity({ ...chosen, count })}
                />
              </Field>
              <Field label={t("nutrition.portion")} htmlFor={`${id}-portion`}>
                <Select
                  id={`${id}-portion`}
                  value={chosen.portion}
                  onChange={(e) => {
                    const portion = Number(e.target.value);
                    // Grams and pieces have nothing in common, so the number starts over.
                    setQuantity({ portion, count: portion < 0 ? Math.round(amount) || 100 : chosen.portion < 0 ? 1 : chosen.count });
                  }}
                >
                  {source.portions.map((p, i) => (
                    <option key={i} value={i}>
                      {`${text.portion({ key: null, name: p.name })} (${text.amount(p.amount, source.unit)})`}
                    </option>
                  ))}
                  <option value={-1}>{t(`nutrition.unitNames.${source.unit}`)}</option>
                </Select>
              </Field>
            </div>
            <NutrientList values={nutrientsFor(source.per100, amount)} />
          </>
        )}

        {step.kind === "quick" && <QuickFields id={id} form={quick} onChange={setQuick} error={caloriesError} />}

        {step.kind !== "choose" && (
          <div className="grid grid-cols-2 gap-4">
            <MomentFields value={moment} onChange={setMoment} />
          </div>
        )}
      </div>
      {creating && (
        <FoodFormDialog
          initialName={query.trim()}
          onClose={() => setCreating(false)}
          onSaved={(foodId) => {
            setQuantity(null);
            setStep({ kind: "amount", item: { kind: "food", id: foodId } });
          }}
        />
      )}
    </Dialog>
  );
}

function QuickFields({ id, form, onChange, error }: { id: string; form: QuickForm; onChange: (form: QuickForm) => void; error: boolean }) {
  const { t } = useTranslation();
  const shown = (value: number | null) => (value === null ? null : Math.round(value * 10) / 10);
  const set = (key: Exclude<keyof Nutrients, "fiber" | "sugar" | "salt">) => (value: number | null) => onChange({ ...form, [key]: value });
  return (
    <>
      <p className="text-sm text-ink-muted">{t("nutrition.quickHint")}</p>
      <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
        <Field label={t("nutrition.caloriesLabel")} htmlFor={`${id}-calories`} error={error ? t("nutrition.caloriesRequired") : undefined} errorId={`${id}-calories-error`}>
          <NumberInput id={`${id}-calories`} autoFocus max={20_000} value={shown(form.calories)} aria-invalid={error || undefined} aria-describedby={error ? `${id}-calories-error` : undefined} onChange={set("calories")} />
        </Field>
        <Field label={t("nutrition.label")} htmlFor={`${id}-name`}>
          <TextInput id={`${id}-name`} name="entry-name" placeholder={t("nutrition.labelPlaceholder")} value={form.name} onChange={(e) => onChange({ ...form, name: e.target.value })} />
        </Field>
      </div>
      <div className="grid grid-cols-3 gap-4">
        {MACROS.map((m) => (
          <Field key={m} label={t("nutrition.grams", { name: t(`nutrition.nutrients.${m}`) })} htmlFor={`${id}-${m}`}>
            <NumberInput id={`${id}-${m}`} max={2000} placeholder={t("nutrition.optional")} value={shown(form[m])} onChange={set(m)} />
          </Field>
        ))}
      </div>
    </>
  );
}
