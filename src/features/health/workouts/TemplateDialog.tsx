import { useId, useMemo, useState } from "react";
import { Accessibility, KeyboardSensor, PointerSensor, type DragDropManagerInput, type DragEndEvent, type DragOverEvent, type DragStartEvent } from "@dnd-kit/dom";
import { move } from "@dnd-kit/helpers";
import { DragDropProvider } from "@dnd-kit/react";
import { useSortable } from "@dnd-kit/react/sortable";
import { GripVertical, Info, Plus, Trash2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, IconButton } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Field, TextArea, TextInput } from "../../../components/ui/fields";
import { DurationInput, NumberInput } from "../../../components/ui/ParsedInput";
import type { Exercise } from "../../../data/exercisesRepository";
import { newId } from "../../../data/records";
import { useExercises } from "../../../data/useQuery";
import { NO_VALUES, type ExerciseType, type TemplateExercise, type WorkoutTemplate } from "../../../lib/workouts";
import { ExerciseDialog } from "./ExerciseDialog";
import { ExercisePicker } from "./ExercisePicker";
import { FIELDS, useFieldName, ValueInput } from "./SetValueFields";

const MAX_SETS = 50;

const DEFAULTS: Record<ExerciseType, Partial<TemplateExercise>> = {
  weight: { sets: 3, reps: 10, rest: 90 },
  bodyweight: { sets: 3, reps: 12, rest: 60 },
  time: { sets: 3, seconds: 30, rest: 45 },
  cardio: { sets: 1, seconds: 1200, rest: null },
};

interface TemplateDialogProps {
  title: string;
  template: WorkoutTemplate;
  /** Also saves when nothing was changed, for a new template or a copy. */
  isNew?: boolean;
  onSave: (template: WorkoutTemplate) => void | Promise<void>;
  onDelete?: () => void;
  onClose: () => void;
}

/** Exercises of a workout with their planned values. */
export function TemplateDialog({ title, template, isNew = false, onSave, onDelete, onClose }: TemplateDialogProps) {
  const { t } = useTranslation();
  const { byId } = useExercises();
  const [form, setForm] = useState(template);
  const [showError, setShowError] = useState(false);
  const [picking, setPicking] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const ids = { name: useId(), note: useId(), error: useId() };
  const noName = form.name.trim() === "";
  const dirty = JSON.stringify(form) !== JSON.stringify(template);

  const save = async () => {
    if (noName) {
      setShowError(true);
      document.getElementById(ids.name)?.focus();
      return;
    }
    if (dirty || isNew) await onSave({ ...form, exercises: form.exercises.map((e) => ({ ...e, sets: Math.max(1, e.sets) })) });
    onClose();
  };

  const setExercises = (change: (list: TemplateExercise[]) => TemplateExercise[]) => setForm((f) => ({ ...f, exercises: change(f.exercises) }));
  const add = (exercises: Exercise[]) =>
    setExercises((list) => [...list, ...exercises.map((e): TemplateExercise => ({ ...NO_VALUES, id: newId(), exerciseId: e.id, sets: 1, rest: null, note: "", ...DEFAULTS[e.type] }))]);

  // Screen readers get the names of the exercises instead of ids.
  const plugins = useMemo<DragDropManagerInput["plugins"]>(() => {
    const nameOf = (id: unknown) => byId.get(form.exercises.find((e) => e.id === id)?.exerciseId ?? "")?.name ?? "";
    const place = (event: DragOverEvent | DragEndEvent) => form.exercises.findIndex((e) => e.id === event.operation.target?.id) + 1;
    const accessibility = Accessibility.configure({
      screenReaderInstructions: { draggable: t("workouts.dragHelp") },
      announcements: {
        dragstart: ({ operation: { source } }: DragStartEvent) => (source ? t("board.dragStart", { title: nameOf(source.id) }) : undefined),
        dragover: (event: DragOverEvent) => (event.operation.target ? t("workouts.dragPlace", { n: place(event) }) : undefined),
        dragend: (event: DragEndEvent) => (event.canceled ? t("board.dragCancel") : t("workouts.dragDone")),
      },
    });
    return (defaults) => [...defaults.filter((p) => p !== Accessibility), accessibility];
  }, [t, byId, form.exercises]);

  return (
    <Dialog
      title={title}
      width="xl"
      onClose={onClose}
      onSubmit={save}
      dirty={dirty}
      footer={
        <>
          {onDelete && (
            <Button variant="danger" icon={Trash2} onClick={onDelete}>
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
        <Field label={t("common.name")} htmlFor={ids.name} error={showError && noName ? t("common.nameRequired") : undefined} errorId={ids.error}>
          <TextInput
            id={ids.name}
            name="template-name"
            autoFocus={form.name === ""}
            value={form.name}
            placeholder={t("workouts.templateNamePlaceholder")}
            aria-invalid={showError && noName}
            aria-describedby={showError && noName ? ids.error : undefined}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </Field>

        <section className="grid grid-cols-1 gap-2">
          <h3 className="ui-subheading text-sm font-bold">{t("workouts.exercises")}</h3>
          {form.exercises.length === 0 ? (
            <EmptyState text={t("workouts.templateEmpty")} />
          ) : (
            <DragDropProvider sensors={SENSORS} plugins={plugins} onDragEnd={(event) => setExercises((list) => move(list, event))}>
              <ol className="grid grid-cols-1 gap-2">
                {form.exercises.map((e, index) => (
                  <ExerciseRow
                    key={e.id}
                    item={e}
                    index={index}
                    exercise={byId.get(e.exerciseId)}
                    onChange={(patch) => setExercises((list) => list.map((x) => (x.id === e.id ? { ...x, ...patch } : x)))}
                    onRemove={() => setExercises((list) => list.filter((x) => x.id !== e.id))}
                    onView={() => setViewing(e.exerciseId)}
                  />
                ))}
              </ol>
            </DragDropProvider>
          )}
          <Button icon={Plus} size="sm" className="w-fit" onClick={() => setPicking(true)}>
            {t("workouts.addExercises")}
          </Button>
        </section>

        <Field label={t("workouts.note")} htmlFor={ids.note}>
          <TextArea id={ids.note} rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </Field>
      </div>
      {picking && <ExercisePicker onPick={add} onClose={() => setPicking(false)} />}
      {viewing && <ExerciseDialog exerciseId={viewing} onClose={() => setViewing(null)} />}
    </Dialog>
  );
}

const SENSORS = [PointerSensor, KeyboardSensor];

interface ExerciseRowProps {
  item: TemplateExercise;
  index: number;
  exercise: Exercise | undefined;
  onChange: (patch: Partial<TemplateExercise>) => void;
  onRemove: () => void;
  onView: () => void;
}

function ExerciseRow({ item, index, exercise, onChange, onRemove, onView }: ExerciseRowProps) {
  const { t } = useTranslation();
  const fieldName = useFieldName();
  const id = useId();
  const { ref, handleRef, isDragging } = useSortable({ id: item.id, index });
  const type = exercise?.type ?? "weight";
  const name = exercise?.name ?? t("workouts.unknownExercise");

  return (
    <li ref={ref} className={`ui-board-card grid grid-cols-[auto_1fr_auto] items-start gap-x-2 p-3 ${isDragging ? "z-10" : ""}`}>
      <button ref={handleRef} type="button" aria-label={t("workouts.moveExercise", { name })} className="ui-button-ghost grid cursor-grab place-items-center p-1.5">
        <GripVertical size={18} strokeWidth={2.4} aria-hidden="true" />
      </button>
      <p className="self-center font-semibold">{name}</p>
      <span className="flex">
        <IconButton icon={Info} label={t("workouts.about", { name })} onClick={onView} />
        <IconButton icon={X} label={t("workouts.removeExercise", { name })} onClick={onRemove} />
      </span>
      <div className="col-span-2 col-start-2 mt-1 flex flex-wrap gap-2">
        <Small label={t("workouts.fields.sets")} htmlFor={`${id}-sets`}>
          <NumberInput id={`${id}-sets`} whole max={MAX_SETS} value={item.sets || null} onChange={(sets) => onChange({ sets: sets ?? 0 })} onBlur={() => item.sets < 1 && onChange({ sets: 1 })} />
        </Small>
        {FIELDS[type].map((field) => (
          <Small key={field} label={fieldName(field, type)} htmlFor={`${id}-${field}`} wide={field === "band"}>
            <ValueInput id={`${id}-${field}`} field={field} type={type} values={item} onChange={onChange} />
          </Small>
        ))}
        <Small label={t("workouts.fields.rest")} htmlFor={`${id}-rest`}>
          <DurationInput id={`${id}-rest`} plain="seconds" value={item.rest} onChange={(rest) => onChange({ rest })} />
        </Small>
        <div className="min-w-44 flex-1">
          <Small label={t("workouts.note")} htmlFor={`${id}-note`} fill>
            <TextInput id={`${id}-note`} value={item.note} onChange={(e) => onChange({ note: e.target.value })} />
          </Small>
        </div>
      </div>
    </li>
  );
}

function Small({ label, htmlFor, wide = false, fill = false, children }: { label: string; htmlFor: string; wide?: boolean; fill?: boolean; children: React.ReactNode }) {
  return (
    <div className={`grid content-end gap-1 ${fill ? "" : wide ? "w-36" : "w-24"}`}>
      <label htmlFor={htmlFor} className="truncate text-xs text-ink-muted">
        {label}
      </label>
      {children}
    </div>
  );
}
