import { useMemo, useState } from "react";
import { EyeOff, Plus, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../../app/editors";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Select } from "../../../components/ui/fields";
import { useFoods } from "../../../data/useQuery";
import { FOOD_GROUPS, type FoodGroup } from "../../../lib/nutrition";
import { FoodDialog } from "./FoodDialog";
import { FoodFormDialog } from "./FoodFormDialog";
import { searchByName } from "./foodSearch";
import { useNutritionText } from "./useNutritionText";

const PAGE = 120;

/** Built-in foods and the user's own ones. */
export function FoodsView() {
  const { t } = useTranslation();
  const editors = useEditors();
  const text = useNutritionText();
  const { list } = useFoods();
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<FoodGroup | "" | "own">("");
  const [showHidden, setShowHidden] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const hiddenCount = useMemo(() => list.filter((f) => f.hidden).length, [list]);
  const found = useMemo(() => {
    const available = list.filter((f) => !f.deleted && (showHidden || !f.hidden) && (group === "" || (group === "own" ? !f.builtin || f.changed : f.group === group)));
    return query.trim() === "" ? available : searchByName(available, query);
  }, [list, showHidden, group, query]);

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-52 flex-[2]">
          <Search size={18} strokeWidth={2.4} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            autoComplete="off"
            spellCheck={false}
            aria-label={t("nutrition.findFoodOnly")}
            placeholder={t("nutrition.findFoodOnly")}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
            className="ui-input min-h-10 w-full py-1 pr-3 pl-10"
          />
        </div>
        <Select
          className="min-w-44 flex-1"
          aria-label={t("nutrition.group")}
          value={group}
          onChange={(e) => {
            setGroup(e.target.value as typeof group);
            setLimit(PAGE);
          }}
        >
          <option value="">{t("nutrition.allGroups")}</option>
          <option value="own">{t("nutrition.ownFoods")}</option>
          {FOOD_GROUPS.map((g) => (
            <option key={g} value={g}>
              {t(`nutrition.groups.${g}`)}
            </option>
          ))}
        </Select>
        <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
          {t("nutrition.newFood")}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        <p aria-live="polite" className="text-ink-muted">
          {t("nutrition.found", { n: found.length })}
        </p>
        {hiddenCount > 0 && (
          <label className="flex cursor-pointer items-center gap-2 font-medium">
            <input type="checkbox" className="ui-checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
            {t("workouts.showHidden", { n: hiddenCount })}
          </label>
        )}
      </div>
      {found.length === 0 ? (
        <EmptyState text={t(group === "own" && query.trim() === "" ? "nutrition.ownEmpty" : "nutrition.notFound")} />
      ) : (
        <ul aria-label={t("nutrition.foods")} className="ui-rows grid grid-cols-1 gap-2 lg:grid-cols-2 2xl:grid-cols-3">
          {found.slice(0, limit).map((f) => (
            <li key={f.id}>
              <button type="button" onClick={() => setOpen(f.id)} className="ui-task-chip flex h-full w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left">
                <span className={`min-w-0 flex-1 ${f.hidden ? "opacity-60" : ""}`}>
                  <span className="block truncate font-medium">{f.name}</span>
                  <span className="block truncate text-xs text-ink-muted tabular-nums">{[t(`nutrition.groups.${f.group}`), text.macros(f.per100)].filter(Boolean).join(" · ")}</span>
                </span>
                {f.hidden && <EyeOff size={16} strokeWidth={2.4} role="img" aria-label={t("workouts.hiddenMark")} className="shrink-0 text-ink-muted" />}
                {!f.builtin && <span className="ui-chip shrink-0 px-2 py-0.5 text-xs">{t("nutrition.own")}</span>}
                <span className="shrink-0 text-sm font-semibold tabular-nums">{text.kcal(f.per100.calories)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {found.length > limit && (
        <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => setLimit(limit + PAGE)}>
          {t("workouts.showMore")}
        </Button>
      )}
      <p className="text-sm text-ink-muted">{t("nutrition.foodsHint")}</p>
      {creating && <FoodFormDialog initialName={query.trim()} onClose={() => setCreating(false)} />}
      {open && (
        <FoodDialog
          foodId={open}
          onClose={() => setOpen(null)}
          onLog={() => {
            setOpen(null);
            editors.logFood({ item: { kind: "food", id: open } });
          }}
        />
      )}
    </div>
  );
}
