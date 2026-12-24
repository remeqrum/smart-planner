import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CheckCheck, Flame, Info, Plus, Repeat2, Trash2, TrendingUp, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button, IconButton } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Field, TextArea, TextInput } from "../../../components/ui/fields";
import { NumberInput } from "../../../components/ui/ParsedInput";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { bodyRepository } from "../../../data/bodyRepository";
import { exercisesRepository, type Exercise } from "../../../data/exercisesRepository";
import { programsRepository } from "../../../data/programsRepository";
import { newId } from "../../../data/records";
import { workoutsRepository } from "../../../data/workoutsRepository";
import { useExercises } from "../../../data/useQuery";
import { formatDateString } from "../../../lib/format";
import { todayDate } from "../../../lib/time";
import { exceedsPlan, lastResult, repeatSet, setsFromPlan, suggestNext, type Suggestion } from "../../../lib/workoutLog";
import { NO_VALUES, WORKOUT_LOCATIONS, type SessionExercise, type SetValues, type WorkoutSession, type WorkoutSet } from "../../../lib/workouts";
import { estimateCalories } from "../../../lib/workoutStats";
import { useSettings } from "../../../settings/SettingsProvider";
import { useHealthText } from "../useHealthText";
import { ExerciseDialog } from "./ExerciseDialog";
import { ExercisePicker } from "./ExercisePicker";
import { timeOf } from "./PlanWorkoutDialog";
import { FIELDS, useFieldName, ValueInput } from "./SetValueFields";
import { useProgressionSteps } from "./useProgressionSteps";

export type SessionTarget = { sessionId: string } | { plannedId: string } | { free: true };

interface Loaded {
  session: WorkoutSession;
  isNew: boolean;
  history: WorkoutSession[];
  /** Weight in kg by date, the oldest first. */
  weights: { date: string; value: number }[];
}

const newSession = (values: Partial<WorkoutSession>): WorkoutSession => ({
  id: newId(),
  plannedId: null,
  title: "",
  date: todayDate(),
  location: "gym",
  minutes: null,
  note: "",
  calories: null,
  caloriesSource: null,
  exercises: [],
  ...values,
});

/** The stored workout, or a new one filled in from the plan. */
async function load(target: SessionTarget, language: "ru" | "en"): Promise<Loaded | null> {
  const [history, measurements] = await Promise.all([workoutsRepository.listSessions(), bodyRepository.listMeasurements()]);
  const weights = measurements.filter((m) => m.type === "weight");
  const existing = history.find((s) => ("sessionId" in target ? s.id === target.sessionId : "plannedId" in target && s.plannedId === target.plannedId));
  if (existing) return { session: existing, isNew: false, history, weights };
  if ("sessionId" in target) return null;
  if ("free" in target) return { session: newSession({ location: history[0]?.location ?? "gym" }), isNew: true, history, weights };

  const planned = (await workoutsRepository.listPlanned()).find((w) => w.id === target.plannedId);
  if (!planned) return null;
  const template = planned.templateId ? await programsRepository.getTemplate(planned.templateId) : null;
  const exercises = new Map((await exercisesRepository.list(language)).map((e) => [e.id, e]));
  // Results are entered after the workout, so it cannot be in the future.
  const today = todayDate();
  const date = planned.date < today ? planned.date : today;
  return {
    session: newSession({
      plannedId: planned.id,
      title: planned.title,
      date,
      location: planned.location,
      minutes: planned.allDay ? null : timeOf(planned).minutes,
      exercises: (template?.exercises ?? []).filter((e) => exercises.has(e.exerciseId)).map((e) => ({ id: newId(), exerciseId: e.exerciseId, note: "", sets: setsFromPlan(e, lastResult(history, e.exerciseId, { date })?.exercise ?? null, newId) })),
    }),
    isNew: true,
    history,
    weights,
  };
}

/** Results of a workout. */
export function SessionDialog({ target, onClose }: { target: SessionTarget; onClose: () => void }) {
  const { language } = useSettings().settings;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    let alive = true;
    load(target, language).then(
      (result) => alive && (result ? setLoaded(result) : onClose()),
      (err: unknown) => {
        console.error(err);
        onClose();
      },
    );
    return () => {
      alive = false;
    };
    // The target does not change while the dialog is open.
  }, []);
  return loaded && <SessionEditor {...loaded} onClose={onClose} />;
}

function SessionEditor({ session, isNew, history, weights, onClose }: Loaded & { onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const text = useHealthText();
  const { byId } = useExercises();
  const [form, setForm] = useState(session);
  const [error, setError] = useState(false);
  const [picking, setPicking] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const ids = { title: useId(), date: useId(), minutes: useId(), calories: useId(), note: useId() };
  const dirty = JSON.stringify(form) !== JSON.stringify(session);

  // The weight known on the day of the workout, or the first one after it.
  const bodyWeight = weights.filter((w) => w.date <= form.date).at(-1)?.value ?? weights[0]?.value;
  const estimate = bodyWeight === undefined ? null : estimateCalories(form, byId, bodyWeight);
  // An estimate that was taken over follows the changes, a number from a watch stays.
  const calories = form.caloriesSource === "estimated" ? (estimate ?? form.calories) : form.calories;

  const setExercises = (change: (list: SessionExercise[]) => SessionExercise[]) => {
    setError(false);
    setForm((f) => ({ ...f, exercises: change(f.exercises) }));
  };
  const setSets = (exerciseId: string, change: (sets: WorkoutSet[]) => WorkoutSet[]) => setExercises((list) => list.map((e) => (e.id === exerciseId ? { ...e, sets: change(e.sets) } : e)));

  const add = (exercises: Exercise[]) =>
    setExercises((list) => [
      ...list,
      ...exercises.map((e): SessionExercise => {
        // The first set starts from the last results.
        const last = lastResult(history, e.id, { date: form.date, sessionId: form.id })?.exercise.sets.find((s) => s.done);
        const { reps, weight, band, seconds, distance } = last ?? NO_VALUES;
        return { id: newId(), exerciseId: e.id, note: "", sets: [{ ...repeatSet([], newId()), reps, weight, band, seconds, distance }] };
      }),
    ]);

  const allSets = form.exercises.flatMap((e) => e.sets);
  const doneCount = allSets.filter((s) => s.done).length;

  const save = async () => {
    if (allSets.length > 0 && doneCount === 0) return setError(true);
    await workoutsRepository.saveSession({ ...form, calories, title: form.title.trim() || t("workouts.workout") });
    onClose();
  };

  const remove = async () => {
    await workoutsRepository.removeSession(session.id);
    toast.deleted(t("workouts.sessionDeleted"), () => workoutsRepository.restoreSession(session.id));
    onClose();
  };

  /** Enter checks the set off and goes on to the next one. */
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const row = e.target instanceof HTMLInputElement && e.target.type !== "checkbox" ? e.target.closest<HTMLElement>("[data-set]") : null;
    if (e.key !== "Enter" || !row || e.ctrlKey) return;
    e.preventDefault();
    const [exerciseId, setId] = row.dataset.set!.split("/");
    setSets(exerciseId, (sets) => sets.map((s) => (s.id === setId ? { ...s, done: true } : s)));
    const rows = [...(listRef.current?.querySelectorAll<HTMLElement>("[data-set]") ?? [])];
    const next = rows[rows.indexOf(row) + 1]?.querySelector<HTMLInputElement>("input");
    next?.focus();
    next?.select();
  };

  return (
    <Dialog
      title={t(isNew ? "workouts.logTitle" : "workouts.session")}
      width="xl"
      onClose={onClose}
      onSubmit={save}
      dirty={dirty}
      footer={
        <>
          {!isNew && (
            <Button variant="danger" icon={Trash2} onClick={remove}>
              {t("common.delete")}
            </Button>
          )}
          {error ? (
            <p role="alert" className="min-w-0 flex-1 text-sm font-semibold text-danger">
              {t("workouts.nothingDone")}
            </p>
          ) : (
            <p aria-live="polite" className="min-w-0 flex-1 text-sm text-ink-muted">
              {allSets.length > 0 && t("workouts.setsDone", { done: doneCount, total: allSets.length })}
            </p>
          )}
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary">
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <div className="grid items-start gap-4 sm:grid-cols-[1fr_10rem_10.5rem]">
          <Field label={t("common.title")} htmlFor={ids.title}>
            <TextInput id={ids.title} name="session-title" value={form.title} placeholder={t("workouts.workout")} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <Field label={t("workouts.date")} htmlFor={ids.date}>
            <TextInput id={ids.date} type="date" required max={todayDate()} value={form.date} onChange={(e) => e.target.value && setForm({ ...form, date: e.target.value })} />
          </Field>
          <Field label={t("workouts.duration")} htmlFor={ids.minutes}>
            <NumberInput id={ids.minutes} whole max={24 * 60} value={form.minutes} onChange={(minutes) => setForm({ ...form, minutes })} />
          </Field>
        </div>

        <section className="grid grid-cols-1 gap-3" onKeyDown={onKeyDown}>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <h3 className="ui-subheading text-sm font-bold">{t("workouts.exercises")}</h3>
            {allSets.length > 0 && <p className="flex-1 text-sm text-ink-muted">{t("workouts.enterHint")}</p>}
            {doneCount < allSets.length && (
              <Button size="sm" icon={CheckCheck} onClick={() => setExercises((list) => list.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, done: true })) })))}>
                {t("workouts.allDone")}
              </Button>
            )}
          </div>
          {form.exercises.length === 0 ? (
            <EmptyState text={t("workouts.sessionEmpty")} />
          ) : (
            <ol ref={listRef} className="grid grid-cols-1 gap-3">
              {form.exercises.map((item) => (
                <ExerciseLog
                  key={item.id}
                  item={item}
                  exercise={byId.get(item.exerciseId)}
                  last={lastResult(history, item.exerciseId, { date: form.date, sessionId: form.id })}
                  suggest={isNew}
                  onSets={(change) => setSets(item.id, change)}
                  onNote={(note) => setExercises((list) => list.map((e) => (e.id === item.id ? { ...e, note } : e)))}
                  onRemove={() => setExercises((list) => list.filter((e) => e.id !== item.id))}
                  onView={() => setViewing(item.exerciseId)}
                />
              ))}
            </ol>
          )}
          <Button icon={Plus} size="sm" className="w-fit" onClick={() => setPicking(true)}>
            {t("workouts.addExercises")}
          </Button>
        </section>

        <div className="grid items-start gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Field label={t("workouts.calories")} htmlFor={ids.calories}>
              <NumberInput id={ids.calories} whole max={20_000} value={calories} onChange={(value) => setForm({ ...form, calories: value, caloriesSource: value === null ? null : "manual" })} />
            </Field>
            {form.caloriesSource === "estimated" ? (
              <p className="text-sm text-ink-muted">{t("workouts.caloriesEstimated")}</p>
            ) : estimate !== null ? (
              estimate !== form.calories && (
                <Button size="sm" variant="ghost" icon={Flame} className="w-fit" onClick={() => setForm({ ...form, calories: estimate, caloriesSource: "estimated" })}>
                  {t("workouts.useEstimate", { n: text.count(estimate) })}
                </Button>
              )
            ) : (
              <p className="text-sm text-ink-muted">{t(bodyWeight === undefined ? "workouts.estimateNeedsWeight" : "workouts.estimateNeedsTime")}</p>
            )}
          </div>
          <div className="grid gap-1.5">
            <span className="text-sm font-semibold">{t("workouts.location")}</span>
            <SegmentedControl size="sm" label={t("workouts.location")} value={form.location} onChange={(location) => setForm({ ...form, location })} options={WORKOUT_LOCATIONS.map((l) => ({ value: l, label: t(`workouts.locations.${l}`) }))} />
          </div>
        </div>
        <Field label={t("workouts.note")} htmlFor={ids.note}>
          <TextArea id={ids.note} rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </Field>
      </div>
      {picking && <ExercisePicker onPick={add} onClose={() => setPicking(false)} />}
      {viewing && <ExerciseDialog exerciseId={viewing} onClose={() => setViewing(null)} />}
    </Dialog>
  );
}

interface ExerciseLogProps {
  item: SessionExercise;
  exercise: Exercise | undefined;
  last: ReturnType<typeof lastResult>;
  /** Suggest a progression: only while the results are entered for the first time. */
  suggest: boolean;
  onSets: (change: (sets: WorkoutSet[]) => WorkoutSet[]) => void;
  onNote: (note: string) => void;
  onRemove: () => void;
  onView: () => void;
}

function ExerciseLog({ item, exercise, last, suggest, onSets, onNote, onRemove, onView }: ExerciseLogProps) {
  const { t } = useTranslation();
  const { dateFormat } = useSettings().settings;
  const text = useHealthText();
  const steps = useProgressionSteps();
  const fieldName = useFieldName();
  const type = exercise?.type ?? "weight";
  const name = exercise?.name ?? t("workouts.unknownExercise");
  const fields = FIELDS[type];
  const suggestion = useMemo(() => (suggest && last ? suggestNext(type, last.exercise, steps) : null), [suggest, last, type, steps]);
  const open = item.sets.filter((s) => !s.done);
  const offered = suggestion && open.length > 0 && open.every((s) => exceedsPlan(suggestion, s)) ? suggestion : null;

  const change = (id: string, patch: Partial<SetValues & Pick<WorkoutSet, "done">>) => onSets((sets) => sets.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const applySuggestion = (values: Suggestion) => onSets((sets) => sets.map((s) => (s.done ? s : { ...s, ...values })));

  return (
    <li className="ui-board-card grid grid-cols-1 gap-2 p-3">
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{name}</p>
          {last && (
            <p className="text-sm text-ink-muted tabular-nums">
              {t("workouts.lastTime", { date: formatDateString(last.date, dateFormat), sets: text.sets(last.exercise.sets.filter((s) => s.done), type) })}
            </p>
          )}
          {offered && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
              <TrendingUp size={16} strokeWidth={2.4} aria-hidden="true" className="text-success" />
              <span>{t("workouts.suggestion", { value: text.suggestion(offered) })}</span>
              <Button size="sm" className="min-h-7!" onClick={() => applySuggestion(offered)}>
                {t("workouts.fillIn")}
              </Button>
            </p>
          )}
        </div>
        <IconButton icon={Info} label={t("workouts.about", { name })} onClick={onView} />
        <IconButton icon={X} label={t("workouts.removeExercise", { name })} onClick={onRemove} />
      </div>

      {item.sets.length > 0 && (
        <table className="w-fit text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-muted">
              <th className="w-8 font-normal">{t("workouts.setNumber")}</th>
              {fields.map((f) => (
                <th key={f} className="px-1 font-normal">
                  {fieldName(f, type)}
                </th>
              ))}
              <th className="px-2 text-center font-normal">{t("workouts.done")}</th>
              <th>
                <span className="sr-only">{t("common.delete")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {item.sets.map((s, i) => (
              <tr key={s.id} data-set={`${item.id}/${s.id}`}>
                <td className="text-ink-muted tabular-nums">{i + 1}</td>
                {fields.map((f) => (
                  <td key={f} className="px-1 py-0.5">
                    <ValueInput field={f} type={type} values={s} onChange={(patch) => change(s.id, patch)} label={`${name}, ${t("workouts.setN", { n: i + 1 })}, ${fieldName(f, type)}`} className={`py-1.5! ${f === "band" ? "w-36!" : "w-24!"}`} />
                  </td>
                ))}
                <td className="px-2 text-center">
                  <input type="checkbox" className="ui-checkbox align-middle" checked={s.done} aria-label={`${name}, ${t("workouts.setN", { n: i + 1 })}: ${t("workouts.done")}`} onChange={(e) => change(s.id, { done: e.target.checked })} />
                </td>
                <td>
                  <IconButton icon={X} size={16} label={t("workouts.removeSet", { n: i + 1 })} onClick={() => onSets((sets) => sets.filter((x) => x.id !== s.id))} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" icon={item.sets.length > 0 ? Repeat2 : Plus} onClick={() => onSets((sets) => [...sets, repeatSet(sets, newId())])}>
          {t(item.sets.length > 0 ? "workouts.repeatSet" : "workouts.addSet")}
        </Button>
        {open.length > 0 && (
          <Button size="sm" variant="ghost" icon={CheckCheck} onClick={() => onSets((sets) => sets.map((s) => ({ ...s, done: true })))}>
            {t("workouts.exerciseDone")}
          </Button>
        )}
        <TextInput className="min-w-40 min-h-9! flex-1 text-sm" aria-label={`${name}: ${t("workouts.note")}`} placeholder={t("workouts.note")} value={item.note} onChange={(e) => onNote(e.target.value)} />
      </div>
    </li>
  );
}
