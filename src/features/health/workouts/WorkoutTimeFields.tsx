import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ReminderFields } from "../../../components/ReminderFields";
import { Field, TextInput } from "../../../components/ui/fields";
import { NumberInput } from "../../../components/ui/ParsedInput";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import type { Exercise } from "../../../data/exercisesRepository";
import { WORKOUT_LOCATIONS, type WorkoutLocation } from "../../../lib/workouts";

export interface WorkoutTimeForm {
  date: string;
  /** HH:MM or "" for the whole day. */
  time: string;
  minutes: number;
  location: WorkoutLocation;
  reminders: number[];
}

export const DEFAULT_TIME = "18:00";

/** The gym as soon as one exercise can only be done there. */
export function placeFor(exercises: { exerciseId: string }[], byId: Map<string, Exercise>): WorkoutLocation {
  return exercises.length === 0 || exercises.some((e) => byId.get(e.exerciseId)?.location === "gym") ? "gym" : "home";
}

interface WorkoutTimeFieldsProps {
  value: WorkoutTimeForm;
  onChange: (patch: Partial<WorkoutTimeForm>) => void;
  dateLabel: string;
  /** Between the time and the reminders. */
  children?: ReactNode;
}

/** When and where: shared by a single workout and a whole program. */
export function WorkoutTimeFields({ value, onChange, dateLabel, children }: WorkoutTimeFieldsProps) {
  const { t } = useTranslation();
  const ids = { date: useId(), time: useId(), minutes: useId() };
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={dateLabel} htmlFor={ids.date}>
          <TextInput id={ids.date} type="date" required value={value.date} onChange={(e) => e.target.value && onChange({ date: e.target.value })} />
        </Field>
        <Field label={t("workouts.time")} htmlFor={ids.time}>
          <TextInput
            id={ids.time}
            type="time"
            value={value.time}
            // Reminders of a workout without a time are whole days, like for all-day events.
            onChange={(e) => onChange({ time: e.target.value, ...(e.target.value === "" && { reminders: value.reminders.filter((m) => m % 1440 === 0) }) })}
          />
        </Field>
        <Field label={t("workouts.duration")} htmlFor={ids.minutes}>
          <NumberInput id={ids.minutes} whole max={24 * 60 - 1} disabled={value.time === ""} value={value.minutes || null} onChange={(minutes) => onChange({ minutes: minutes ?? 0 })} onBlur={() => value.minutes < 5 && onChange({ minutes: 5 })} />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-1.5">
        <span className="text-sm font-semibold">{t("workouts.location")}</span>
        <SegmentedControl size="sm" label={t("workouts.location")} value={value.location} onChange={(location) => onChange({ location })} options={WORKOUT_LOCATIONS.map((l) => ({ value: l, label: t(`workouts.locations.${l}`) }))} />
      </div>
      {children}
      <ReminderFields value={value.reminders} allDay={value.time === ""} onChange={(reminders) => onChange({ reminders })} />
    </>
  );
}
