import { useEffect, useId, useMemo, useState } from "react";
import { ClipboardCheck, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../../app/editors";
import { RecurrenceFields } from "../../../components/RecurrenceFields";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field, Select, TextInput } from "../../../components/ui/fields";
import { programsRepository } from "../../../data/programsRepository";
import { useExercises, usePlannedWorkouts, usePrograms, useQuery, useTemplates } from "../../../data/useQuery";
import { workoutsRepository, type PlanInput } from "../../../data/workoutsRepository";
import { buildRule, defaultRecurrence, moveRecurrence, occurrencesBetween, type RecurrenceForm } from "../../../lib/recurrence";
import { addDays, daysBetween, fromInstant, minutesBetween, systemTimeZone, todayDate } from "../../../lib/time";
import { estimateMinutes } from "../../../lib/workoutLog";
import { workoutStatus, type PlannedWorkout, type WorkoutTemplate } from "../../../lib/workouts";
import { ScopeDialog } from "../../calendar/ScopeDialog";
import { PlanPreview } from "./PlanPreview";
import { StatusChip } from "./StatusChip";
import { DEFAULT_TIME, placeFor, WorkoutTimeFields, type WorkoutTimeForm } from "./WorkoutTimeFields";

/** Workouts without an end are planned this far ahead. */
const DAYS_AHEAD = 364;

export interface PlanDraft {
  date?: string;
  time?: string;
  templateId?: string | null;
}

interface PlanForm extends WorkoutTimeForm {
  title: string;
  templateId: string | null;
}

/** Local date, time and length of a planned workout. */
export function timeOf(w: PlannedWorkout): { date: string; time: string; minutes: number } {
  if (w.allDay) return { date: w.start, time: "", minutes: 60 };
  return { ...fromInstant(w.start), minutes: minutesBetween(w.start, w.end) };
}

/** Plans a workout, or shows a planned one. */
export function PlanWorkoutDialog({ plannedId, draft, onClose }: { plannedId?: string; draft?: PlanDraft; onClose: () => void }) {
  const planned = usePlannedWorkouts();
  const workout = planned.find((w) => w.id === plannedId);
  if (plannedId && !workout) return null;
  return <PlanEditor key={workout?.id ?? "new"} workout={workout} planned={planned} draft={draft} onClose={onClose} />;
}

function PlanEditor({ workout, planned, draft = {}, onClose }: { workout?: PlannedWorkout; planned: PlannedWorkout[]; draft?: PlanDraft; onClose: () => void }) {
  const { t } = useTranslation();
  const editors = useEditors();
  const toast = useToast();
  const { byId } = useExercises();
  const templates = useTemplates();
  const programs = usePrograms();
  const [initial, setInitial] = useState<PlanForm>(() =>
    workout
      ? { ...timeOf(workout), title: workout.title, templateId: workout.templateId, location: workout.location, reminders: workout.reminders }
      : { date: draft.date ?? todayDate(), time: draft.time ?? DEFAULT_TIME, minutes: 60, title: "", templateId: draft.templateId ?? null, location: "gym", reminders: [60] },
  );
  const [form, setForm] = useState(initial);
  const [recurrence, setRecurrence] = useState<RecurrenceForm>(() => defaultRecurrence(initial.date));
  const [asking, setAsking] = useState<"edit" | "delete" | null>(null);
  const ids = { template: useId(), title: useId() };
  const update = (patch: Partial<PlanForm>) => {
    if (patch.date) setRecurrence((r) => moveRecurrence(r, form.date, patch.date!));
    setForm((f) => ({ ...f, ...patch }));
  };

  const template = useQuery<WorkoutTemplate | null>(() => (form.templateId ? programsRepository.getTemplate(form.templateId) : Promise.resolve(null)), null, ["programs"], form.templateId ?? "");
  const shownTemplate = template?.id === form.templateId ? template : null;
  const known = [...templates, ...programs.flatMap((p) => p.templates)];

  /** Name, length and place that follow from a template. */
  const fromTemplate = (chosen: WorkoutTemplate): Partial<PlanForm> => ({
    title: chosen.name,
    minutes: estimateMinutes(chosen.exercises),
    location: placeFor(chosen.exercises, byId),
  });

  // A workout planned from the card of a template.
  const prefill = !workout && initial.templateId !== null && initial.title === "" && shownTemplate !== null && byId.size > 0;
  useEffect(() => {
    if (!prefill) return;
    const next = { ...initial, ...fromTemplate(shownTemplate!) };
    setInitial(next);
    setForm(next);
  }, [prefill]);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const status = workout && workoutStatus(workout, todayDate());

  // The rest of the program or of the repeated workouts.
  const following = useMemo(() => {
    if (!workout?.seriesId) return [];
    return planned.filter((w) => w.id !== workout.id && w.date > workout.date && w.sessionId === null && w.seriesId === workout.seriesId);
  }, [workout, planned]);

  const rule = workout ? null : buildRule(recurrence, form.date);
  const dates = rule ? occurrencesBetween(rule, form.date, form.date, addDays(form.date, DAYS_AHEAD)) : [form.date];

  const inputFor = (programId: string | null): PlanInput => ({
    ...form,
    minutes: Math.max(5, form.minutes),
    title: form.title.trim() || shownTemplate?.name || t("workouts.workout"),
    programId,
  });

  const saveThis = async () => {
    if (workout && dirty) await workoutsRepository.updatePlanned([{ workout, input: inputFor(workout.programId) }], systemTimeZone());
  };

  const saveFollowing = async () => {
    if (!workout) return;
    const shift = daysBetween(workout.date, form.date);
    const input = inputFor(workout.programId);
    // Only what was changed here: the other workouts may have been moved or adjusted on their own.
    const changes = Object.fromEntries(changedKeys.filter((key) => key !== "date").map((key) => [key, input[key]]));
    await workoutsRepository.updatePlanned(
      [
        { workout, input },
        ...following.map((w) => ({ workout: w, input: { ...timeOf(w), title: w.title, templateId: w.templateId, programId: w.programId, location: w.location, reminders: w.reminders, ...changes, date: addDays(w.date, shift) } })),
      ],
      systemTimeZone(),
    );
  };

  // A new name or template belongs to one workout only, and so do the length and the place that come with it.
  const shared = form.templateId === initial.templateId ? (["date", "time", "minutes", "location", "reminders"] as const) : (["date", "time", "reminders"] as const);
  const changedKeys = shared.filter((key) => JSON.stringify(form[key]) !== JSON.stringify(initial[key]));

  const save = async () => {
    if (workout) {
      if (changedKeys.length > 0 && following.length > 0) return setAsking("edit");
      await saveThis();
    } else {
      const undo = await workoutsRepository.plan(dates.map((date) => ({ ...inputFor(null), date })), systemTimeZone());
      if (dates.length > 1) toast.show({ message: t("workouts.plannedCount", { n: dates.length }), actionLabel: t("common.undo"), onAction: undo });
    }
    onClose();
  };

  const removeWorkouts = async (list: PlannedWorkout[]) => {
    const undo = await workoutsRepository.removePlanned(list);
    toast.deleted(t(list.length > 1 ? "workouts.plannedDeletedMany" : "workouts.plannedDeleted"), undo);
    onClose();
  };

  const log = async () => {
    await saveThis();
    editors.logWorkout({ plannedId: workout!.id });
  };

  return (
    <Dialog
      title={workout ? workout.title : t("workouts.planTitle")}
      width="lg"
      onClose={onClose}
      onSubmit={save}
      dirty={dirty}
      footer={
        <>
          {workout && (
            <Button variant="danger" icon={Trash2} onClick={() => (following.length > 0 ? setAsking("delete") : removeWorkouts([workout]))}>
              {t("common.delete")}
            </Button>
          )}
          <span className="flex-1" />
          {(!workout || dirty) && <Button onClick={onClose}>{t("common.cancel")}</Button>}
          {/* Results are for workouts that could already happen. An early one is moved to today first. */}
          {workout && form.date <= todayDate() && (
            <Button icon={ClipboardCheck} variant={dirty ? "secondary" : "primary"} onClick={log}>
              {t("workouts.logResults")}
            </Button>
          )}
          {(!workout || dirty) && (
            <Button type="submit" variant="primary" disabled={dates.length === 0}>
              {t("common.save")}
            </Button>
          )}
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        {status && status !== "planned" && <StatusChip status={status} />}
        {workout && shownTemplate && <PlanPreview template={shownTemplate} date={workout.date} />}
        <Field label={t("workouts.template")} htmlFor={ids.template}>
          <Select
            id={ids.template}
            className="w-full"
            value={form.templateId ?? ""}
            onChange={(e) => {
              const chosen = known.find((x) => x.id === e.target.value);
              update({ templateId: e.target.value || null, ...(chosen && fromTemplate(chosen)) });
            }}
          >
            <option value="">{t("workouts.noTemplate")}</option>
            {/* The template of an old plan may be deleted by now. */}
            {form.templateId && shownTemplate && !known.some((x) => x.id === form.templateId) && <option value={form.templateId}>{shownTemplate.name}</option>}
            {templates.length > 0 && (
              <optgroup label={t("workouts.myTemplates")}>
                {templates.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </optgroup>
            )}
            {programs.map((p) => (
              <optgroup key={p.id} label={p.name}>
                {p.templates.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>
        <Field label={t("common.title")} htmlFor={ids.title}>
          <TextInput id={ids.title} name="workout-title" value={form.title} placeholder={shownTemplate?.name ?? t("workouts.workout")} onChange={(e) => update({ title: e.target.value })} />
        </Field>
        <WorkoutTimeFields value={form} onChange={update} dateLabel={t("workouts.date")}>
          {!workout && (
            <div>
              <RecurrenceFields value={recurrence} startDate={form.date} onChange={setRecurrence} error={dates.length === 0 ? t("recurrence.neverHappens") : undefined} />
              {rule && recurrence.end === "never" && <p className="mt-1 text-sm text-ink-muted">{t("workouts.repeatHint", { n: dates.length })}</p>}
            </div>
          )}
        </WorkoutTimeFields>
        {!workout && shownTemplate && (
          <section>
            <h3 className="ui-subheading text-sm font-bold">{t("workouts.plan")}</h3>
            <PlanPreview template={shownTemplate} date={form.date} />
          </section>
        )}
      </div>
      {asking && (
        <ScopeDialog
          action={asking}
          texts={{ title: t(`calendar.scope.${asking}`), this: t("workouts.scopeThis"), following: t("workouts.scopeFollowing", { n: following.length }) }}
          onSelect={async (scope) => {
            if (asking === "delete") return removeWorkouts(scope === "this" ? [workout!] : [workout!, ...following]);
            await (scope === "this" ? saveThis() : saveFollowing());
            onClose();
          }}
          onClose={() => setAsking(null)}
        />
      )}
    </Dialog>
  );
}
