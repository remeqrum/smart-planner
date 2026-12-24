import { useMemo } from "react";
import { Copy, Play, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button, IconButton } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { programFromPreset, type ProgramPreset } from "../../../data/programLibrary";
import { copyTemplate, programsRepository } from "../../../data/programsRepository";
import { useExercises } from "../../../data/useQuery";
import { weekdayName } from "../../../lib/recurrenceText";
import type { Program, WorkoutTemplate } from "../../../lib/workouts";
import { useSettings } from "../../../settings/SettingsProvider";
import { useHealthText } from "../useHealthText";

interface PresetDialogProps {
  preset: ProgramPreset;
  /** The program was copied and is to be started right away. */
  onStart: (program: Program) => void;
  onClose: () => void;
}

/** What is in a ready-made program. Taking it makes a copy that belongs to the user. */
export function PresetDialog({ preset, onStart, onClose }: PresetDialogProps) {
  const { t } = useTranslation();
  const { language } = useSettings().settings;
  const toast = useToast();
  const text = useHealthText();
  const { byId } = useExercises();
  const program = useMemo(() => programFromPreset(preset, language), [preset, language]);

  const take = async (start: boolean) => {
    await programsRepository.saveProgram(program);
    if (start) return onStart(program);
    toast.show({ message: t("workouts.programAdded") });
    onClose();
  };
  const takeTemplate = async (template: WorkoutTemplate) => {
    await programsRepository.saveTemplate(copyTemplate(template));
    toast.show({ message: t("workouts.templateAdded") });
  };
  const daysOf = (template: WorkoutTemplate) =>
    program.days
      .filter((d) => d.templateId === template.id)
      .map((d) => (program.cycleWeeks > 1 ? t("workouts.dayOfWeek", { day: weekdayName(d.weekday, language), n: d.week }) : weekdayName(d.weekday, language)))
      .join(", ");

  return (
    <Dialog
      title={preset.name[language]}
      width="lg"
      onClose={onClose}
      footer={
        <>
          <span className="flex-1" />
          <Button icon={Plus} onClick={() => take(false)}>
            {t("workouts.takeProgram")}
          </Button>
          <Button variant="primary" icon={Play} onClick={() => take(true)}>
            {t("workouts.takeAndStart")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <p>{preset.description[language]}</p>
        <p className="text-sm text-ink-muted">
          {t("workouts.programFacts", { weeks: program.weeks, perWeek: program.days.length / program.cycleWeeks })}. {t("workouts.disclaimer")}
        </p>
        {program.templates.map((template) => (
          <section key={template.id}>
            <div className="flex items-center gap-2">
              <h3 className="font-bold">{template.name}</h3>
              <span className="flex-1 text-sm text-ink-muted">{daysOf(template)}</span>
              <IconButton icon={Copy} label={t("workouts.takeTemplate", { name: template.name })} onClick={() => takeTemplate(template)} />
            </div>
            {template.note && <p className="text-sm text-ink-muted">{template.note}</p>}
            <ul className="mt-1 text-sm">
              {template.exercises.map((e) => (
                <li key={e.id} className="flex gap-3 border-b border-line-soft py-1 last:border-0">
                  <span className="min-w-0 flex-1">
                    {byId.get(e.exerciseId)?.name}
                    {e.note && <span className="block text-xs text-ink-muted">{e.note}</span>}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{text.plan(e, byId.get(e.exerciseId)?.type ?? "weight")}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
