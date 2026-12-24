import { useMemo, useState } from "react";
import { BookOpen, CalendarPlus, CircleStop, Copy, FileText, Layers, Play, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../../app/editors";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button, IconButton } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Select } from "../../../components/ui/fields";
import { PROGRAM_GOALS, PROGRAM_LEVELS, PROGRAM_LIBRARY, type ProgramGoal, type ProgramLevel, type ProgramPreset } from "../../../data/programLibrary";
import { copyProgram, copyTemplate, programsRepository } from "../../../data/programsRepository";
import { newId } from "../../../data/records";
import { useExercises, usePlannedWorkouts, usePrograms, useTemplates } from "../../../data/useQuery";
import { workoutsRepository } from "../../../data/workoutsRepository";
import { useToday } from "../../../lib/useToday";
import { WORKOUT_LOCATIONS, workoutStatus, type Program, type WorkoutLocation, type WorkoutTemplate } from "../../../lib/workouts";
import { useSettings } from "../../../settings/SettingsProvider";
import { PresetDialog } from "./PresetDialog";
import { emptyProgram, ProgramDialog } from "./ProgramDialog";
import { StartProgramDialog } from "./StartProgramDialog";
import { TemplateDialog } from "./TemplateDialog";

const COLOR = "var(--color-section-health)";

type Open =
  | { kind: "program"; program: Program; isNew: boolean }
  | { kind: "start"; program: Program }
  | { kind: "template"; template: WorkoutTemplate; isNew: boolean }
  | { kind: "preset"; preset: ProgramPreset }
  | null;

/** Programs and templates of the user, and the ready-made ones. */
export function PlansView() {
  const { t } = useTranslation();
  const { language } = useSettings().settings;
  const editors = useEditors();
  const toast = useToast();
  const today = useToday();
  const programs = usePrograms();
  const templates = useTemplates();
  const planned = usePlannedWorkouts();
  const { byId } = useExercises();
  const [open, setOpen] = useState<Open>(null);
  const [level, setLevel] = useState<ProgramLevel | "">("");
  const [goal, setGoal] = useState<ProgramGoal | "">("");
  const [location, setLocation] = useState<WorkoutLocation | "">("");

  const ahead = useMemo(() => {
    const byProgram = new Map<string, typeof planned>();
    for (const w of planned) {
      if (w.programId && workoutStatus(w, today) === "planned") byProgram.set(w.programId, [...(byProgram.get(w.programId) ?? []), w]);
    }
    return byProgram;
  }, [planned, today]);
  const presets = PROGRAM_LIBRARY.filter((p) => (level === "" || p.level === level) && (goal === "" || p.goals.includes(goal)) && (location === "" || p.location === location));

  const stop = async (program: Program) => {
    const undo = await workoutsRepository.removePlanned(ahead.get(program.id) ?? []);
    toast.deleted(t("workouts.programStopped"), undo);
  };

  const removeProgram = async (program: Program) => {
    // Its workouts that are still ahead leave the calendar with it.
    const undo = await workoutsRepository.removePlanned(ahead.get(program.id) ?? []);
    await programsRepository.setProgramDeleted(program.id, true);
    toast.deleted(t("workouts.programDeleted"), async () => {
      await programsRepository.setProgramDeleted(program.id, false);
      await undo();
    });
    setOpen(null);
  };

  const removeTemplate = async (id: string) => {
    await programsRepository.removeTemplate(id);
    toast.deleted(t("workouts.templateDeleted"), () => programsRepository.restoreTemplate(id));
    setOpen(null);
  };

  const summary = (x: WorkoutTemplate) => x.exercises.map((e) => byId.get(e.exerciseId)?.name ?? "").filter(Boolean).join(", ");

  return (
    <div className="ui-sections grid grid-cols-1 gap-5">
      <Card
        title={t("workouts.myPrograms")}
        icon={Layers}
        color={COLOR}
        action={
          <Button size="sm" icon={Plus} onClick={() => setOpen({ kind: "program", program: emptyProgram(), isNew: true })}>
            {t("workouts.newProgram")}
          </Button>
        }
      >
        {programs.length === 0 ? (
          <EmptyState text={t("workouts.programsEmpty")} />
        ) : (
          <ul className="ui-rows grid grid-cols-1 gap-2">
            {programs.map((program) => {
              const left = ahead.get(program.id)?.length ?? 0;
              return (
                <li key={program.id} className="ui-task-chip flex flex-wrap items-center gap-2 pr-2">
                  <button type="button" onClick={() => setOpen({ kind: "program", program, isNew: false })} className="min-w-48 flex-1 cursor-pointer rounded-control px-4 py-2.5 text-left">
                    <span className="block font-medium">{program.name}</span>
                    <span className="block text-xs text-ink-muted">
                      {t("workouts.programFacts", { weeks: program.weeks, perWeek: Math.round((program.days.length / program.cycleWeeks) * 10) / 10 })}
                      {left > 0 && ` · ${t("workouts.programAhead", { n: left })}`}
                    </span>
                  </button>
                  <Button size="sm" variant={left > 0 ? "secondary" : "primary"} icon={Play} onClick={() => setOpen({ kind: "start", program })}>
                    {t(left > 0 ? "workouts.restart" : "workouts.start")}
                  </Button>
                  {left > 0 && (
                    <Button size="sm" icon={CircleStop} onClick={() => stop(program)}>
                      {t("workouts.stop")}
                    </Button>
                  )}
                  <IconButton icon={Copy} label={t("workouts.copyNamed", { name: program.name })} onClick={() => setOpen({ kind: "program", program: copyProgram(program, t("workouts.copyOf", { name: program.name })), isNew: true })} />
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card
        title={t("workouts.myTemplates")}
        icon={FileText}
        color={COLOR}
        action={
          <Button size="sm" icon={Plus} onClick={() => setOpen({ kind: "template", template: { id: newId(), programId: null, name: "", note: "", exercises: [] }, isNew: true })}>
            {t("workouts.newTemplate")}
          </Button>
        }
      >
        {templates.length === 0 ? (
          <EmptyState text={t("workouts.templatesEmpty")} />
        ) : (
          <ul className="ui-rows grid grid-cols-1 gap-2 xl:grid-cols-2">
            {templates.map((template) => (
              <li key={template.id} className="ui-task-chip flex items-center gap-1 pr-2">
                <button type="button" onClick={() => setOpen({ kind: "template", template, isNew: false })} className="min-w-0 flex-1 cursor-pointer rounded-control px-4 py-2.5 text-left">
                  <span className="block truncate font-medium">{template.name}</span>
                  <span className="block truncate text-xs text-ink-muted">{summary(template) || t("workouts.exercisesCount", { n: 0 })}</span>
                </button>
                <IconButton icon={CalendarPlus} label={t("workouts.planNamed", { name: template.name })} onClick={() => editors.planWorkout({ templateId: template.id })} />
                <IconButton icon={Copy} label={t("workouts.copyNamed", { name: template.name })} onClick={() => setOpen({ kind: "template", template: copyTemplate(template, { name: t("workouts.copyOf", { name: template.name }) }), isNew: true })} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={t("workouts.presets")} icon={BookOpen} color={COLOR}>
        <p className="mb-3 text-sm text-ink-muted">{t("workouts.disclaimer")}</p>
        <div className="mb-3 flex flex-wrap gap-2">
          <Select aria-label={t("workouts.level")} value={level} onChange={(e) => setLevel(e.target.value as ProgramLevel | "")}>
            <option value="">{t("workouts.anyLevel")}</option>
            {PROGRAM_LEVELS.map((l) => (
              <option key={l} value={l}>
                {t(`workouts.levels.${l}`)}
              </option>
            ))}
          </Select>
          <Select aria-label={t("workouts.goal")} value={goal} onChange={(e) => setGoal(e.target.value as ProgramGoal | "")}>
            <option value="">{t("workouts.anyGoal")}</option>
            {PROGRAM_GOALS.map((g) => (
              <option key={g} value={g}>
                {t(`workouts.goals.${g}`)}
              </option>
            ))}
          </Select>
          <Select aria-label={t("workouts.location")} value={location} onChange={(e) => setLocation(e.target.value as WorkoutLocation | "")}>
            <option value="">{t("workouts.anyLocation")}</option>
            {WORKOUT_LOCATIONS.map((l) => (
              <option key={l} value={l}>
                {t(`workouts.locations.${l}`)}
              </option>
            ))}
          </Select>
        </div>
        {presets.length === 0 ? (
          <EmptyState text={t("workouts.presetsNotFound")} />
        ) : (
          <ul className="ui-rows grid grid-cols-1 gap-2 xl:grid-cols-2">
            {presets.map((preset) => (
              <li key={preset.id}>
                <button type="button" onClick={() => setOpen({ kind: "preset", preset })} className="ui-task-chip flex h-full w-full cursor-pointer flex-col gap-1.5 px-4 py-3 text-left">
                  <span className="font-semibold">{preset.name[language]}</span>
                  <span className="text-sm text-ink-muted">{preset.description[language]}</span>
                  <span className="ui-words mt-auto flex flex-wrap gap-1.5 pt-1 text-xs">
                    {[t(`workouts.levels.${preset.level}`), ...preset.goals.map((g) => t(`workouts.goals.${g}`)), t(`workouts.locations.${preset.location}`)].map((tag) => (
                      <span key={tag} className="ui-chip px-2 py-0.5">
                        {tag}
                      </span>
                    ))}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {open?.kind === "program" && <ProgramDialog program={open.program} isNew={open.isNew} ahead={ahead.get(open.program.id)?.length ?? 0} onDelete={open.isNew ? undefined : () => removeProgram(open.program)} onClose={() => setOpen(null)} />}
      {open?.kind === "start" && <StartProgramDialog program={open.program} onClose={() => setOpen(null)} />}
      {open?.kind === "template" && (
        <TemplateDialog
          title={t(open.isNew ? "workouts.newTemplate" : "workouts.template")}
          template={open.template}
          isNew={open.isNew}
          onSave={(template) => programsRepository.saveTemplate(template)}
          onDelete={open.isNew ? undefined : () => removeTemplate(open.template.id)}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === "preset" && <PresetDialog preset={open.preset} onClose={() => setOpen(null)} onStart={(program) => setOpen({ kind: "start", program })} />}
    </div>
  );
}
