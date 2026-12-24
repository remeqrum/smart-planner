import { useId, useState } from "react";
import { Copy, Pencil, Plus, Trash2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, IconButton } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Field, Select, TextArea, TextInput } from "../../../components/ui/fields";
import { NumberInput } from "../../../components/ui/ParsedInput";
import { copyTemplate, programsRepository } from "../../../data/programsRepository";
import { newId } from "../../../data/records";
import { useTemplates } from "../../../data/useQuery";
import { MAX_PROGRAM_WEEKS } from "../../../lib/programSchedule";
import { weekdayName } from "../../../lib/recurrenceText";
import type { Program, WorkoutTemplate } from "../../../lib/workouts";
import { useSettings } from "../../../settings/SettingsProvider";
import { TemplateDialog } from "./TemplateDialog";

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

export const emptyProgram = (): Program => ({ id: newId(), name: "", note: "", weeks: 8, cycleWeeks: 1, templates: [], days: [] });

interface ProgramDialogProps {
  program: Program;
  isNew?: boolean;
  /** How many of its workouts are still ahead in the calendar. */
  ahead?: number;
  onDelete?: () => void;
  onClose: () => void;
}

/** A program as a whole: its workouts and the schedule. */
export function ProgramDialog({ program, isNew = false, ahead = 0, onDelete, onClose }: ProgramDialogProps) {
  const { t } = useTranslation();
  const { language } = useSettings().settings;
  const ownTemplates = useTemplates();
  const [form, setForm] = useState(program);
  const [showErrors, setShowErrors] = useState(false);
  const [editing, setEditing] = useState<{ template: WorkoutTemplate; isNew: boolean } | null>(null);
  const ids = { name: useId(), weeks: useId(), cycle: useId(), note: useId(), copy: useId(), error: useId() };
  const noName = form.name.trim() === "";
  const cycle = Math.min(MAX_PROGRAM_WEEKS, Math.max(1, form.cycleWeeks));
  const days = form.days.filter((d) => d.week <= cycle);
  const noDays = days.length === 0;
  const scheduleChanged = ["days", "weeks", "cycleWeeks"].some((key) => JSON.stringify(form[key as keyof Program]) !== JSON.stringify(program[key as keyof Program]));
  const dirty = JSON.stringify(form) !== JSON.stringify(program);

  const save = async () => {
    if (noName || noDays) {
      setShowErrors(true);
      if (noName) document.getElementById(ids.name)?.focus();
      return;
    }
    if (dirty || isNew) await programsRepository.saveProgram({ ...form, weeks: Math.max(1, form.weeks), cycleWeeks: cycle, days });
    onClose();
  };

  const putTemplate = (template: WorkoutTemplate) =>
    setForm((f) => ({ ...f, templates: f.templates.some((x) => x.id === template.id) ? f.templates.map((x) => (x.id === template.id ? template : x)) : [...f.templates, template] }));
  const removeTemplate = (id: string) => setForm((f) => ({ ...f, templates: f.templates.filter((x) => x.id !== id), days: f.days.filter((d) => d.templateId !== id) }));
  const setDay = (week: number, weekday: number, templateId: string) =>
    setForm((f) => {
      const rest = f.days.filter((d) => d.week !== week || d.weekday !== weekday);
      return { ...f, days: templateId === "" ? rest : [...rest, { id: newId(), week, weekday, templateId }].sort((a, b) => a.week - b.week || a.weekday - b.weekday) };
    });
  const newTemplate = (): WorkoutTemplate => ({ id: newId(), programId: form.id, name: "", note: "", exercises: [] });

  return (
    <Dialog
      title={t(isNew ? "workouts.newProgram" : "workouts.program")}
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
        <div role="status" className="contents">
          {ahead > 0 && scheduleChanged && <p className="ui-note rounded-control bg-surface-alt p-3 text-sm">{t("workouts.scheduleHint", { n: ahead })}</p>}
        </div>
        <div className="grid items-start gap-4 sm:grid-cols-[1fr_9rem_9rem]">
          <Field label={t("common.name")} htmlFor={ids.name} error={showErrors && noName ? t("common.nameRequired") : undefined} errorId={ids.error}>
            <TextInput
              id={ids.name}
              name="program-name"
              autoFocus={form.name === ""}
              value={form.name}
              aria-invalid={showErrors && noName}
              aria-describedby={showErrors && noName ? ids.error : undefined}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </Field>
          <Field label={t("workouts.weeks")} htmlFor={ids.weeks}>
            <NumberInput id={ids.weeks} whole max={MAX_PROGRAM_WEEKS} value={form.weeks || null} onChange={(weeks) => setForm({ ...form, weeks: weeks ?? 0 })} onBlur={() => form.weeks < 1 && setForm({ ...form, weeks: 1 })} />
          </Field>
          <Field label={t("workouts.cycleWeeks")} htmlFor={ids.cycle}>
            <NumberInput
              id={ids.cycle}
              whole
              max={MAX_PROGRAM_WEEKS}
              value={form.cycleWeeks || null}
              onChange={(cycleWeeks) => setForm({ ...form, cycleWeeks: cycleWeeks ?? 0 })}
              onBlur={() => form.cycleWeeks < 1 && setForm({ ...form, cycleWeeks: 1 })}
            />
          </Field>
        </div>

        <section className="grid grid-cols-1 gap-2">
          <h3 className="ui-subheading text-sm font-bold">{t("workouts.programWorkouts")}</h3>
          {form.templates.length === 0 ? (
            <EmptyState text={t("workouts.programEmpty")} />
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {form.templates.map((template) => (
                <li key={template.id} className="ui-board-card flex items-center gap-1 py-1.5 pr-1.5 pl-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{template.name}</span>
                    <span className="block text-xs text-ink-muted">{t("workouts.exercisesCount", { n: template.exercises.length })}</span>
                  </span>
                  <IconButton icon={Pencil} label={t("workouts.editNamed", { name: template.name })} onClick={() => setEditing({ template, isNew: false })} />
                  <IconButton
                    icon={Copy}
                    label={t("workouts.copyNamed", { name: template.name })}
                    onClick={() => setEditing({ template: copyTemplate(template, { name: t("workouts.copyOf", { name: template.name }), programId: form.id }), isNew: true })}
                  />
                  <IconButton icon={X} label={t("workouts.removeExercise", { name: template.name })} onClick={() => removeTemplate(template.id)} />
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button icon={Plus} size="sm" onClick={() => setEditing({ template: newTemplate(), isNew: true })}>
              {t("workouts.addWorkout")}
            </Button>
            {ownTemplates.length > 0 && (
              <Select
                id={ids.copy}
                aria-label={t("workouts.addFromTemplate")}
                className="py-1.5! text-sm"
                value=""
                onChange={(e) => {
                  const template = ownTemplates.find((x) => x.id === e.target.value);
                  if (template) putTemplate(copyTemplate(template, { programId: form.id }));
                }}
              >
                <option value="">{t("workouts.addFromTemplate")}</option>
                {ownTemplates.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </Select>
            )}
          </div>
        </section>

        {form.templates.length > 0 && (
          <section className="grid grid-cols-1 gap-2">
            <h3 className="ui-subheading text-sm font-bold">{t("workouts.schedule")}</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[44rem] table-fixed text-sm">
                <thead>
                  <tr>
                    {cycle > 1 && <th className="w-16" />}
                    {WEEKDAYS.map((d) => (
                      <th key={d} scope="col" className="px-1 pb-1 font-semibold">
                        {weekdayName(d, language)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: cycle }, (_, i) => i + 1).map((week) => (
                    <tr key={week}>
                      {cycle > 1 && (
                        <th scope="row" className="pr-1 text-left font-normal text-ink-muted">
                          {t("workouts.weekNumber", { n: week })}
                        </th>
                      )}
                      {WEEKDAYS.map((d) => {
                        const value = days.find((x) => x.week === week && x.weekday === d)?.templateId ?? "";
                        return (
                          <td key={d} className="p-0.5">
                            <Select
                              className={`w-full px-1.5! py-1.5! ${value ? "font-semibold" : "text-ink-muted"}`}
                              aria-label={`${t("workouts.weekNumber", { n: week })}, ${weekdayName(d, language)}`}
                              value={value}
                              onChange={(e) => setDay(week, d, e.target.value)}
                            >
                              <option value="">-</option>
                              {form.templates.map((x) => (
                                <option key={x.id} value={x.id}>
                                  {x.name}
                                </option>
                              ))}
                            </Select>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {showErrors && noDays && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {t("workouts.scheduleRequired")}
          </p>
        )}

        <Field label={t("workouts.note")} htmlFor={ids.note}>
          <TextArea id={ids.note} rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </Field>
      </div>
      {editing && <TemplateDialog title={t(editing.isNew ? "workouts.newWorkout" : "workouts.workout")} template={editing.template} isNew={editing.isNew} onSave={putTemplate} onClose={() => setEditing(null)} />}
    </Dialog>
  );
}
