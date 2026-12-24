import { useId, useMemo, useState } from "react";
import { CalendarDays, ListChecks } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../app/editors";
import { ColorItemPicker } from "../../components/ColorItemPicker";
import { RecurrenceFields } from "../../components/RecurrenceFields";
import { useToast } from "../../components/toast/ToastProvider";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Field, TextInput } from "../../components/ui/fields";
import { IconTile } from "../../components/ui/IconTile";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { eventCategoriesRepository, projectsRepository, tagsRepository, type ColorItem, type ColorListRepository } from "../../data/colorListRepository";
import { eventsRepository } from "../../data/eventsRepository";
import { tasksRepository, type Priority } from "../../data/tasksRepository";
import { useEventCategories, useProjects, useTags } from "../../data/useQuery";
import { suggestColor } from "../../lib/colors";
import { formatDateString, formatInstantTime } from "../../lib/format";
import { parsePhrase } from "../../lib/quickEntry/parsePhrase";
import { buildRule, moveRecurrence, occurrenceOnOrAfter } from "../../lib/recurrence";
import { describeRule } from "../../lib/recurrenceText";
import { fromInstant, nowInstant, systemTimeZone, toInstant } from "../../lib/time";
import { useSettings } from "../../settings/SettingsProvider";
import { eventFromForm, moveStart, validateEventForm } from "../calendar/eventForm";
import { taskInputFromForm } from "../tasks/taskForm";
import { completeEntry, entryFromPhrase, findByName, newItemId, newItemName, toEventForm, toTaskForm, type EntryForm } from "./entryForm";

const PRIORITIES: readonly Priority[] = [0, 1, 2, 3];
const EXAMPLES = ["event", "task", "range"] as const;

/** Existing items plus the ones the phrase mentions, which are created on saving. */
function withNew(items: ColorItem[], ids: string[]): ColorItem[] {
  const names = [...new Set(ids)].map(newItemName).filter((name): name is string => name !== null && !findByName(items, name));
  return names.reduce((all, name) => [...all, { id: newItemId(name), name, color: suggestColor(all.map((i) => i.color)) }], items);
}

/** Id in the database: an item that is new in the phrase is created. */
async function storedId(id: string, repository: ColorListRepository): Promise<string> {
  const name = newItemName(id);
  if (name === null) return id;
  const items = await repository.list();
  return (findByName(items, name) ?? (await repository.create({ name, color: suggestColor(items.map((i) => i.color)) }))).id;
}

/** Quick entry (Ctrl+E): a phrase in plain words, and what the app made of it to check before saving. */
export function QuickEntryDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const toast = useToast();
  const editors = useEditors();
  const categories = useEventCategories();
  const projects = useProjects();
  const tags = useTags();
  const timeZone = systemTimeZone();
  const [text, setText] = useState("");
  // Fields corrected by hand win over the phrase, also while the user goes on typing.
  const [edits, setEdits] = useState<Partial<EntryForm>>({});
  const [showErrors, setShowErrors] = useState(false);
  const ids = { phrase: useId(), hint: useId(), title: useId(), date: useId(), end: useId(), error: useId() };

  const empty = text.trim() === "";
  const { parsed, today } = useMemo(() => {
    const now = fromInstant(nowInstant(), timeZone);
    const phrase = parsePhrase(text, {
      today: now.date,
      now: now.time,
      monthFirst: settings.dateFormat === "MM/DD/YYYY",
      projects: projects.map((p) => p.name),
      tags: tags.map((g) => g.name),
    });
    return { parsed: entryFromPhrase(phrase, { categories, projects, tags }, now.date), today: now.date };
  }, [text, timeZone, settings.dateFormat, categories, projects, tags]);

  const form = completeEntry({ ...parsed, ...edits }, today);
  const isEvent = form.kind === "event";
  const allDay = form.time === "";
  const edit = (patch: Partial<EntryForm>) => setEdits((e) => ({ ...e, ...patch }));

  const changeText = (value: string) => {
    setText(value);
    // An empty field is a new start.
    if (value.trim() === "") {
      setEdits({});
      setShowErrors(false);
    }
  };

  /** Moves the start and keeps the length of an event. */
  const move = (date: string, time: string) => {
    if (!date) return edit({ date: "", time: "", endDate: "", endTime: "" });
    if (!form.date) return edit({ date, time, endDate: date, endTime: "" });
    if (!isEvent || allDay !== (time === "")) return edit({ date, time, endDate: isEvent && allDay ? form.endDate : date, endTime: "", recurrence: moveRecurrence(form.recurrence, form.date, date) });
    const moved = moveStart(toEventForm(form), date, time || "09:00", timeZone);
    edit({ date, time, endDate: moved.endDate, endTime: time ? moved.endTime : "", recurrence: moved.recurrence });
  };

  const rule = form.date ? buildRule(form.recurrence, form.date) : null;
  const titleInvalid = form.title.trim() === "";
  const eventError = isEvent ? validateEventForm(toEventForm(form), timeZone) : null;
  const neverHappens = rule !== null && !occurrenceOnOrAfter(rule, form.date, form.date);
  const orderInvalid = eventError === "endBeforeStart";

  const save = async () => {
    if (empty || titleInvalid || neverHappens || orderInvalid) {
      setShowErrors(true);
      if (empty) document.getElementById(ids.phrase)?.focus();
      else if (titleInvalid) document.getElementById(ids.title)?.focus();
      else if (orderInvalid) document.getElementById(ids.end)?.focus();
      return;
    }
    if (isEvent) {
      const { id } = await eventsRepository.create(eventFromForm(toEventForm(form), timeZone));
      toast.show({ message: t("quickEntry.eventAdded"), actionLabel: t("quickEntry.open"), onAction: () => editors.openEvent(id) });
    } else {
      const projectId = form.projectId && (await storedId(form.projectId, projectsRepository));
      const tagIds: string[] = [];
      for (const id of form.tagIds) tagIds.push(await storedId(id, tagsRepository));
      const { id } = await tasksRepository.create(taskInputFromForm(toTaskForm(form, projectId, tagIds), timeZone), tagIds);
      toast.show({ message: t("quickEntry.taskAdded"), actionLabel: t("quickEntry.open"), onAction: () => editors.openTask(id) });
    }
    onClose();
  };

  const summary = () => {
    const day = (date: string) => formatDateString(date, settings.dateFormat);
    const at = (time: string) => formatInstantTime(toInstant(form.date, time, timeZone), settings.timeFormat);
    if (!form.date) return t("tasks.groups.none");
    let when = day(form.date);
    if (form.time) when += `, ${at(form.time)}`;
    if (isEvent) {
      const end = [form.endDate !== form.date ? day(form.endDate) : "", form.time ? at(form.endTime) : ""].filter(Boolean).join(", ");
      if (end) when += ` - ${end}`;
    }
    return rule ? `${when} · ${describeRule(rule, form.date, t, settings.language, settings.dateFormat)}` : when;
  };

  const hasNew = !isEvent && [form.projectId ?? "", ...form.tagIds].some((id) => newItemName(id) !== null);
  const taskOnly = isEvent && ((form.projectId !== null && !form.categoryId) || (form.tagIds.length > 0 && !form.categoryId) || form.priority > 0);

  return (
    <Dialog
      title={t("quickEntry.title")}
      onClose={onClose}
      onSubmit={save}
      dirty={!empty}
      width="lg"
      footer={
        <>
          <span className="flex-1" />
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary">
            {t(isEvent ? "quickEntry.addEvent" : "quickEntry.addTask")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <Field label={t("quickEntry.phrase")} htmlFor={ids.phrase}>
          <TextInput
            id={ids.phrase}
            name="phrase"
            autoFocus
            spellCheck={false}
            maxLength={500}
            className="py-2.5 text-lg"
            placeholder={t("quickEntry.examples.event")}
            aria-describedby={ids.hint}
            value={text}
            onChange={(e) => changeText(e.target.value)}
          />
          <p id={ids.hint} className="text-sm text-ink-muted">
            {t("quickEntry.syntax")}
          </p>
        </Field>

        {empty ? (
          <div className="grid justify-items-start gap-2">
            <p className="text-sm font-semibold">{t("quickEntry.try")}</p>
            {EXAMPLES.map((id) => (
              <button
                key={id}
                type="button"
                className="ui-chip max-w-full cursor-pointer border-2 border-transparent px-3 py-1.5 text-left text-sm transition-[border-color] duration-150 ease-out hover:border-line"
                onClick={() => {
                  changeText(t(`quickEntry.examples.${id}`));
                  document.getElementById(ids.phrase)?.focus();
                }}
              >
                {t(`quickEntry.examples.${id}`)}
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 ui-note rounded-card bg-surface-alt px-4 py-3" aria-live="polite">
              <IconTile icon={isEvent ? CalendarDays : ListChecks} color={`var(--color-section-${isEvent ? "calendar" : "tasks"})`} size="sm" />
              <p className="min-w-0 flex-1">
                <span className="block truncate font-medium">{form.title || t("quickEntry.noTitle")}</span>
                <span className="block text-sm text-ink-muted tabular-nums">{summary()}</span>
              </p>
            </div>

            <SegmentedControl
              label={t("quickEntry.kind")}
              value={form.kind}
              onChange={(kind) => edit({ kind })}
              options={[
                { value: "event", label: t("search.event") },
                { value: "task", label: t("search.task") },
              ]}
            />

            <Field label={t("common.title")} htmlFor={ids.title} error={showErrors && titleInvalid ? t("common.titleRequired") : undefined} errorId={ids.error}>
              <TextInput
                id={ids.title}
                name="title"
                value={form.title}
                aria-invalid={showErrors && titleInvalid}
                aria-describedby={showErrors && titleInvalid ? ids.error : undefined}
                onChange={(e) => edit({ title: e.target.value })}
              />
            </Field>

            {isEvent && (
              <label className="flex w-fit cursor-pointer items-center gap-2 font-medium">
                <input type="checkbox" className="ui-checkbox" checked={allDay} onChange={(e) => move(form.date, e.target.checked ? "" : parsed.time || "09:00")} />
                {t("calendar.allDay")}
              </label>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t(isEvent ? "calendar.start" : "tasks.due")} htmlFor={ids.date}>
                <div className="flex gap-2">
                  <TextInput id={ids.date} type="date" required={isEvent} value={form.date} onChange={(e) => (e.target.value || !isEvent) && move(e.target.value, form.time)} />
                  {form.date && (!isEvent || !allDay) && (
                    <TextInput
                      type="time"
                      className="w-32"
                      required={isEvent}
                      aria-label={t(isEvent ? "calendar.startTime" : "tasks.dueTime")}
                      value={form.time}
                      onChange={(e) => (e.target.value || !isEvent) && move(form.date, e.target.value)}
                    />
                  )}
                </div>
              </Field>
              {isEvent && (
                <Field label={t("calendar.end")} htmlFor={ids.end} error={showErrors && orderInvalid ? t("calendar.endBeforeStart") : undefined} errorId={`${ids.error}-end`}>
                  <div className="flex gap-2">
                    <TextInput
                      id={ids.end}
                      type="date"
                      required
                      value={form.endDate}
                      aria-invalid={showErrors && orderInvalid}
                      aria-describedby={showErrors && orderInvalid ? `${ids.error}-end` : undefined}
                      onChange={(e) => e.target.value && edit({ endDate: e.target.value })}
                    />
                    {!allDay && (
                      <TextInput
                        type="time"
                        className="w-32"
                        required
                        aria-label={t("calendar.endTime")}
                        value={form.endTime}
                        onChange={(e) => e.target.value && edit({ endTime: e.target.value })}
                      />
                    )}
                  </div>
                </Field>
              )}
              {!isEvent && (
                <div className="grid content-start gap-1.5">
                  <span className="text-sm font-semibold">{t("tasks.priority")}</span>
                  <SegmentedControl
                    label={t("tasks.priority")}
                    size="sm"
                    value={form.priority}
                    onChange={(priority) => edit({ priority })}
                    options={PRIORITIES.map((p) => ({ value: p, label: t(`tasks.priorities.${p}`) }))}
                  />
                </div>
              )}
            </div>

            {form.date && (
              <RecurrenceFields
                value={form.recurrence}
                startDate={form.date}
                error={showErrors && neverHappens ? t("recurrence.neverHappens") : undefined}
                onChange={(recurrence) => edit({ recurrence })}
              />
            )}

            {isEvent ? (
              <div className="grid grid-cols-1 gap-1.5">
                <span className="text-sm font-semibold">{t("calendar.category")}</span>
                <ColorItemPicker
                  label={t("calendar.category")}
                  items={categories}
                  selected={form.categoryId ? [form.categoryId] : []}
                  onChange={(selected) => edit({ categoryId: selected[0] ?? null })}
                  noneLabel={t("calendar.noCategory")}
                  createTitle={t("calendar.newCategory")}
                  onCreate={(input) => eventCategoriesRepository.create(input)}
                />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-1.5">
                  <span className="text-sm font-semibold">{t("tasks.project")}</span>
                  <ColorItemPicker
                    label={t("tasks.project")}
                    items={withNew(projects, [form.projectId ?? "", parsed.projectId ?? ""])}
                    selected={form.projectId ? [form.projectId] : []}
                    onChange={(selected) => edit({ projectId: selected[0] ?? null })}
                    noneLabel={t("tasks.inbox")}
                    createTitle={t("tasks.newProject")}
                    onCreate={(input) => projectsRepository.create(input)}
                  />
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  <span className="text-sm font-semibold">{t("tasks.tags")}</span>
                  <ColorItemPicker
                    label={t("tasks.tags")}
                    items={withNew(tags, [...form.tagIds, ...parsed.tagIds])}
                    selected={form.tagIds}
                    onChange={(tagIds) => edit({ tagIds })}
                    multiple
                    createTitle={t("tasks.newTag")}
                    onCreate={(input) => tagsRepository.create(input)}
                  />
                </div>
              </>
            )}
            {hasNew && <p className="text-sm text-ink-muted">{t("quickEntry.willCreate")}</p>}
            {taskOnly && <p className="text-sm text-ink-muted">{t("quickEntry.taskOnly")}</p>}
          </>
        )}
      </div>
    </Dialog>
  );
}
