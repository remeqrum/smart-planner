import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { useExercises, usePlannedWorkouts } from "../../../data/useQuery";
import { workoutsRepository } from "../../../data/workoutsRepository";
import { formatDateString } from "../../../lib/format";
import { nextMonday, scheduleProgram } from "../../../lib/programSchedule";
import { systemTimeZone, todayDate } from "../../../lib/time";
import { estimateMinutes } from "../../../lib/workoutLog";
import { workoutStatus, type Program, type WorkoutLocation } from "../../../lib/workouts";
import { useSettings } from "../../../settings/SettingsProvider";
import { DEFAULT_TIME, placeFor, WorkoutTimeFields, type WorkoutTimeForm } from "./WorkoutTimeFields";

/** Puts the workouts of a program into the calendar. */
export function StartProgramDialog({ program, onClose }: { program: Program; onClose: () => void }) {
  const { t } = useTranslation();
  const { dateFormat } = useSettings().settings;
  const toast = useToast();
  const { byId } = useExercises();
  const planned = usePlannedWorkouts();
  const [chosen, setChosen] = useState<Omit<WorkoutTimeForm, "location"> & { location: WorkoutLocation | null }>(() => ({
    date: nextMonday(todayDate()),
    time: DEFAULT_TIME,
    minutes: Math.max(...program.templates.map((x) => estimateMinutes(x.exercises)), 15),
    location: null,
    reminders: [60],
  }));
  // The exercises arrive after the first render, so the place is only guessed until the user chooses one.
  const form: WorkoutTimeForm = { ...chosen, minutes: Math.max(5, chosen.minutes), location: chosen.location ?? placeFor(program.templates.flatMap((x) => x.exercises), byId) };
  const workouts = useMemo(() => scheduleProgram(program, form.date), [program, form.date]);
  const templates = new Map(program.templates.map((x) => [x.id, x]));
  const running = planned.filter((w) => w.programId === program.id && workoutStatus(w, todayDate()) === "planned");

  const start = async () => {
    const undo = await workoutsRepository.plan(
      workouts.map(({ date, templateId }) => ({ ...form, date, title: templates.get(templateId)?.name ?? program.name, templateId, programId: program.id })),
      systemTimeZone(),
      running,
    );
    toast.show({ message: t("workouts.programStarted", { n: workouts.length }), actionLabel: t("common.undo"), onAction: undo });
    onClose();
  };

  return (
    <Dialog
      title={t("workouts.startNamed", { name: program.name })}
      onClose={onClose}
      onSubmit={start}
      footer={
        <>
          <span className="flex-1" />
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary" disabled={workouts.length === 0}>
            {t("workouts.addToCalendar")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <WorkoutTimeFields value={{ ...form, minutes: chosen.minutes }} onChange={(patch) => setChosen({ ...chosen, ...patch })} dateLabel={t("workouts.startDate")} />
        <div aria-live="polite" className="grid gap-1 ui-note rounded-control bg-surface-alt p-3 text-sm">
          {workouts.length > 0 && (
            <>
              <p className="font-semibold tabular-nums">
                {t("workouts.programSpan", { n: workouts.length, from: formatDateString(workouts[0].date, dateFormat), to: formatDateString(workouts.at(-1)!.date, dateFormat) })}
              </p>
              <p>{t("workouts.programFirst", { name: templates.get(workouts[0].templateId)?.name ?? "" })}</p>
            </>
          )}
          {running.length > 0 && <p>{t("workouts.programRestart", { n: running.length })}</p>}
        </div>
      </div>
    </Dialog>
  );
}
