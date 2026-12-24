import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { CalendarDays, CookingPot, Dumbbell, ListChecks, Search, Utensils } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../app/editors";
import { Dialog } from "../../components/ui/Dialog";
import { eventsRepository, type EventOccurrence } from "../../data/eventsRepository";
import type { Exercise } from "../../data/exercisesRepository";
import type { Food } from "../../data/foodsRepository";
import { tasksRepository, type Task } from "../../data/tasksRepository";
import { useExercises, useFoods, useRecipes } from "../../data/useQuery";
import { formatDateString, formatInstantTime } from "../../lib/format";
import type { Recipe } from "../../lib/nutrition";
import { matchesQuery } from "../../lib/search";
import { fromInstant } from "../../lib/time";
import { useSettings } from "../../settings/SettingsProvider";
import { searchLogItems } from "../health/nutrition/foodSearch";
import { useNutritionText } from "../health/nutrition/useNutritionText";

type Result = { kind: "event"; item: EventOccurrence } | { kind: "task"; item: Task } | { kind: "exercise"; item: Exercise } | { kind: "food"; item: Food } | { kind: "recipe"; item: Recipe };

const ICONS = { event: CalendarDays, task: ListChecks, exercise: Dumbbell, food: Utensils, recipe: CookingPot };

const DEBOUNCE_MS = 120;

/** Search across events, tasks, exercises, foods and recipes (Ctrl+K). Arrow keys move through results, Enter opens one. */
export function SearchDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const editors = useEditors();
  const { list: exercises } = useExercises();
  const { list: foods } = useFoods();
  const recipes = useRecipes();
  const nutritionText = useNutritionText();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [active, setActive] = useState(0);
  const listId = useId();
  const optionId = (i: number) => `${listId}-${i}`;

  useEffect(() => {
    if (query.trim() === "") {
      setResults([]);
      return;
    }
    let alive = true;
    const timer = window.setTimeout(async () => {
      const [events, tasks] = await Promise.all([eventsRepository.search(query, 8), tasksRepository.search(query, 8)]);
      if (!alive) return;
      const found = exercises.filter((e) => !e.hidden && !e.deleted && matchesQuery(query, e.name, e.aliases)).slice(0, 8);
      setResults([
        ...events.map((item) => ({ kind: "event" as const, item })),
        ...tasks.map((item) => ({ kind: "task" as const, item })),
        ...found.map((item) => ({ kind: "exercise" as const, item })),
        ...searchLogItems(foods, recipes, query)
          .slice(0, 8)
          .flatMap((x): Result[] => (x.kind === "food" ? [{ kind: x.kind, item: x.food }] : x.kind === "recipe" ? [{ kind: x.kind, item: x.recipe }] : [])),
      ]);
      setActive(0);
    }, DEBOUNCE_MS);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query, exercises, foods, recipes]);

  const open = (result: Result) => {
    onClose();
    if (result.kind === "event") editors.openEvent(result.item.id, result.item.occurrenceDate);
    else if (result.kind === "task") editors.openTask(result.item.id);
    else if (result.kind === "exercise") editors.openExercise(result.item.id);
    else editors.logFood({ item: { kind: result.kind, id: result.item.id } });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (results.length === 0) return;
    if (e.key === "ArrowDown") setActive((active + 1) % results.length);
    else if (e.key === "ArrowUp") setActive((active - 1 + results.length) % results.length);
    else if (e.key === "Enter") open(results[active]);
    else return;
    e.preventDefault();
  };

  const describe = (r: Result): string => {
    if (r.kind === "event") {
      const e = r.item;
      if (e.allDay) return formatDateString(e.start, settings.dateFormat);
      return `${formatDateString(fromInstant(e.start).date, settings.dateFormat)}, ${formatInstantTime(e.start, settings.timeFormat)}`;
    }
    if (r.kind === "exercise") return r.item.primary.map((m) => t(`workouts.muscles.${m}`)).join(", ");
    if (r.kind === "food") return t(`nutrition.per100.${r.item.unit}`, { value: nutritionText.kcal(r.item.per100.calories) });
    if (r.kind === "recipe") return "";
    const task = r.item;
    const parts = [task.completedAt ? t("tasks.completed") : ""];
    if (task.dueDate) parts.push(formatDateString(task.dueDate, settings.dateFormat));
    return parts.filter(Boolean).join(", ");
  };

  const empty = query.trim() !== "" && results.length === 0;

  return (
    <Dialog title={t("search.title")} onClose={onClose} width="md">
      <div className="grid gap-3">
        <div className="relative">
          <Search size={18} strokeWidth={2.4} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" />
          <input
            autoFocus
            type="search"
            role="combobox"
            aria-label={t("search.title")}
            aria-expanded={results.length > 0}
            aria-controls={listId}
            aria-activedescendant={results.length > 0 ? optionId(active) : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            placeholder={t("search.placeholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            className="ui-input min-h-10 w-full py-1 pr-3 pl-10"
          />
        </div>
        <ul id={listId} role="listbox" aria-label={t("search.results")} className="grid max-h-[50vh] gap-0.5 overflow-y-auto">
          {results.map((r, i) => {
            const Icon = ICONS[r.kind];
            const meta = describe(r);
            return (
              <li
                key={`${r.kind}-${r.item.id}`}
                id={optionId(i)}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => open(r)}
                className={`flex cursor-pointer items-center gap-3 rounded-control px-3 py-2 ${i === active ? "bg-surface-alt" : ""}`}
              >
                <Icon size={18} strokeWidth={2.4} aria-hidden="true" className="shrink-0 text-ink-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{"name" in r.item ? r.item.name : r.item.title}</span>
                  <span className="block text-xs text-ink-muted tabular-nums">
                    {t(`search.${r.kind}`)}
                    {meta && ` · ${meta}`}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
        <p aria-live="polite" className="text-sm text-ink-muted">
          {empty ? t("search.nothing") : query.trim() === "" ? t("search.hint") : ""}
        </p>
      </div>
    </Dialog>
  );
}
