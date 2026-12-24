import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Field, TextInput } from "../../../components/ui/fields";
import { fromInstant, nowInstant, todayDate } from "../../../lib/time";

export interface Moment {
  date: string;
  time: string;
}

/** Now for today, noon for any other day. */
export function momentOn(date: string | undefined): Moment {
  const today = todayDate();
  return !date || date === today ? { date: today, time: fromInstant(nowInstant()).time } : { date, time: "12:00" };
}

/** Day and time of an entry. */
export function MomentFields({ value, onChange }: { value: Moment; onChange: (value: Moment) => void }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <>
      <Field label={t("workouts.date")} htmlFor={`${id}-date`}>
        <TextInput id={`${id}-date`} type="date" required value={value.date} onChange={(e) => e.target.value && onChange({ ...value, date: e.target.value })} />
      </Field>
      <Field label={t("nutrition.time")} htmlFor={`${id}-time`}>
        <TextInput id={`${id}-time`} type="time" required value={value.time} onChange={(e) => e.target.value && onChange({ ...value, time: e.target.value })} />
      </Field>
    </>
  );
}
