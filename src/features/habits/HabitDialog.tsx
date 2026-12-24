import { useId, useState } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../components/toast/ToastProvider";
import { Button } from "../../components/ui/Button";
import { ColorSwatches } from "../../components/ui/ColorSwatches";
import { Dialog } from "../../components/ui/Dialog";
import { Field, Select, TextInput } from "../../components/ui/fields";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { WeekdayPicker } from "../../components/WeekdayPicker";
import { habitsRepository, type Habit, type HabitSchedule } from "../../data/habitsRepository";
import { suggestColor } from "../../lib/colors";
import { todayDate } from "../../lib/time";

const KINDS: HabitSchedule["kind"][] = ["daily", "weekdays", "weekly"];
const TIMES = [1, 2, 3, 4, 5, 6];

interface HabitDialogProps {
  habit?: Habit;
  usedColors: string[];
  onClose: () => void;
}

export function HabitDialog({ habit, usedColors, onClose }: HabitDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const [initial] = useState(() => ({
    name: habit?.name ?? "",
    color: habit?.color ?? suggestColor(usedColors),
    kind: habit?.schedule.kind ?? "daily",
    weekdays: habit?.schedule.kind === "weekdays" ? habit.schedule.weekdays : [1, 2, 3, 4, 5],
    times: habit?.schedule.kind === "weekly" ? habit.schedule.times : 3,
    startDate: habit?.startDate ?? todayDate(),
  }));
  const [form, setForm] = useState(initial);
  const [showError, setShowError] = useState(false);
  const ids = { name: useId(), error: useId(), times: useId(), start: useId() };
  const update = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });
  const invalid = form.name.trim() === "";

  const save = async () => {
    if (invalid) {
      setShowError(true);
      document.getElementById(ids.name)?.focus();
      return;
    }
    const schedule: HabitSchedule =
      form.kind === "weekdays" ? { kind: "weekdays", weekdays: form.weekdays } : form.kind === "weekly" ? { kind: "weekly", times: form.times } : { kind: "daily" };
    const input = { name: form.name, color: form.color, schedule, startDate: form.startDate || initial.startDate };
    if (habit) await habitsRepository.update(habit.id, input);
    else await habitsRepository.create(input);
    onClose();
  };

  const remove = async (id: string) => {
    await habitsRepository.remove(id);
    toast.deleted(t("habits.deleted"), () => habitsRepository.restore(id));
    onClose();
  };

  return (
    <Dialog
      title={t(habit ? "habits.edit" : "habits.new")}
      onClose={onClose}
      onSubmit={save}
      dirty={JSON.stringify(form) !== JSON.stringify(initial)}
      footer={
        <>
          {habit && (
            <Button variant="danger" icon={Trash2} onClick={() => remove(habit.id)}>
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
        <Field label={t("common.name")} htmlFor={ids.name} error={showError && invalid ? t("common.nameRequired") : undefined} errorId={ids.error}>
          <TextInput
            id={ids.name}
            name="name"
            value={form.name}
            autoFocus={!habit}
            placeholder={t("habits.namePlaceholder")}
            aria-invalid={showError && invalid}
            aria-describedby={showError && invalid ? ids.error : undefined}
            onChange={(e) => update({ name: e.target.value })}
          />
        </Field>
        <div className="grid grid-cols-1 gap-1.5">
          <span className="text-sm font-semibold">{t("habits.schedule")}</span>
          <SegmentedControl size="sm" label={t("habits.schedule")} value={form.kind} onChange={(kind) => update({ kind })} options={KINDS.map((k) => ({ value: k, label: t(`habits.schedules.${k}`) }))} />
        </div>
        {form.kind === "weekdays" && <WeekdayPicker label={t("recurrence.weekdays")} value={form.weekdays} onChange={(weekdays) => update({ weekdays })} />}
        {form.kind === "weekly" && (
          <Field label={t("habits.timesPerWeek")} htmlFor={ids.times}>
            <Select id={ids.times} className="w-fit" value={form.times} onChange={(e) => update({ times: Number(e.target.value) })}>
              {TIMES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label={t("habits.startDate")} htmlFor={ids.start}>
          <TextInput id={ids.start} type="date" value={form.startDate} onChange={(e) => update({ startDate: e.target.value })} />
        </Field>
        <div className="grid grid-cols-1 gap-1.5">
          <span className="text-sm font-semibold">{t("common.color")}</span>
          <ColorSwatches label={t("common.color")} value={form.color} onChange={(color) => update({ color })} />
        </div>
      </div>
    </Dialog>
  );
}
