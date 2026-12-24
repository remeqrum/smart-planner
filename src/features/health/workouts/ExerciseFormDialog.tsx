import { useEffect, useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field, TextArea, TextInput } from "../../../components/ui/fields";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { exercisesRepository, type Exercise, type ExerciseInput } from "../../../data/exercisesRepository";
import { EQUIPMENT, EXERCISE_LOCATIONS, EXERCISE_TYPES, MUSCLES, type Muscle } from "../../../lib/workouts";

const EMPTY: ExerciseInput = { name: "", type: "weight", primary: [], secondary: [], equipment: [], location: "both", description: "" };

interface ExerciseFormDialogProps {
  /** Omit to create one. */
  exercise?: Exercise;
  onSaved?: (id: string) => void;
  onClose: () => void;
}

export function ExerciseFormDialog({ exercise, onSaved, onClose }: ExerciseFormDialogProps) {
  const { t } = useTranslation();
  const [initial] = useState<ExerciseInput>(() => {
    if (!exercise) return EMPTY;
    const { name, type, primary, secondary, equipment, location, description } = exercise;
    return { name, type, primary, secondary, equipment, location, description };
  });
  const [form, setForm] = useState(initial);
  const [showErrors, setShowErrors] = useState(false);
  const [used, setUsed] = useState(false);
  const ids = { name: useId(), description: useId(), error: useId() };
  const update = (patch: Partial<ExerciseInput>) => setForm({ ...form, ...patch });
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const noName = form.name.trim() === "";
  const noMuscle = form.primary.length === 0;

  useEffect(() => {
    if (exercise) exercisesRepository.isUsed(exercise.id).then(setUsed, console.error);
  }, [exercise]);

  const save = async () => {
    if (noName || noMuscle) {
      setShowErrors(true);
      if (noName) document.getElementById(ids.name)?.focus();
      return;
    }
    // An untouched built-in exercise must stay as it is in the library, in both languages.
    if (exercise) {
      if (dirty) await exercisesRepository.update(exercise, form);
    } else onSaved?.(await exercisesRepository.create(form));
    onClose();
  };

  const toggled = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);
  // A muscle is either a primary or a secondary one.
  const togglePrimary = (m: Muscle) => update({ primary: toggled(form.primary, m), secondary: form.secondary.filter((s) => s !== m) });
  const toggleSecondary = (m: Muscle) => update({ secondary: toggled(form.secondary, m), primary: form.primary.filter((p) => p !== m) });

  return (
    <Dialog
      title={t(exercise ? "workouts.editExercise" : "workouts.newExercise")}
      width="lg"
      onClose={onClose}
      onSubmit={save}
      dirty={dirty}
      footer={
        <>
          <span className="flex-1" />
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary">
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <Field label={t("common.name")} htmlFor={ids.name} error={showErrors && noName ? t("common.nameRequired") : undefined} errorId={ids.error}>
          <TextInput
            id={ids.name}
            name="exercise-name"
            autoFocus={!exercise}
            value={form.name}
            aria-invalid={showErrors && noName}
            aria-describedby={showErrors && noName ? ids.error : undefined}
            onChange={(e) => update({ name: e.target.value })}
          />
        </Field>
        <Group label={t("workouts.type")} hint={used ? t("workouts.typeLocked") : t(`workouts.typeHints.${form.type}`)}>
          {used ? (
            <p>{t(`workouts.types.${form.type}`)}</p>
          ) : (
            <SegmentedControl size="sm" label={t("workouts.type")} value={form.type} onChange={(type) => update({ type })} options={EXERCISE_TYPES.map((v) => ({ value: v, label: t(`workouts.types.${v}`) }))} />
          )}
        </Group>
        <Group label={t("workouts.primary")} error={showErrors && noMuscle ? t("workouts.muscleRequired") : undefined}>
          <Choices options={MUSCLES} selected={form.primary} onToggle={togglePrimary} name={(m) => t(`workouts.muscles.${m}`)} label={t("workouts.primary")} />
        </Group>
        <Group label={t("workouts.secondary")}>
          <Choices options={MUSCLES} selected={form.secondary} onToggle={toggleSecondary} name={(m) => t(`workouts.muscles.${m}`)} label={t("workouts.secondary")} />
        </Group>
        <Group label={t("workouts.equipmentTitle")}>
          <Choices options={EQUIPMENT} selected={form.equipment} onToggle={(q) => update({ equipment: toggled(form.equipment, q) })} name={(q) => t(`workouts.equipment.${q}`)} label={t("workouts.equipmentTitle")} />
        </Group>
        <Group label={t("workouts.location")}>
          <SegmentedControl size="sm" label={t("workouts.location")} value={form.location} onChange={(location) => update({ location })} options={EXERCISE_LOCATIONS.map((v) => ({ value: v, label: t(`workouts.locations.${v}`) }))} />
        </Group>
        <Field label={t("workouts.technique")} htmlFor={ids.description}>
          <TextArea id={ids.description} value={form.description} onChange={(e) => update({ description: e.target.value })} />
        </Field>
      </div>
    </Dialog>
  );
}

function Group({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {children}
      {hint && <p className="text-sm text-ink-muted">{hint}</p>}
      {error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

interface ChoicesProps<T> {
  label: string;
  options: readonly T[];
  selected: readonly T[];
  name: (option: T) => string;
  onToggle: (option: T) => void;
}

/** Several choices from a list, as small buttons. */
function Choices<T extends string>({ label, options, selected, name, onToggle }: ChoicesProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o} type="button" aria-pressed={selected.includes(o)} onClick={() => onToggle(o)} className="ui-choice px-2.5 py-1 text-sm">
          {name(o)}
        </button>
      ))}
    </div>
  );
}
