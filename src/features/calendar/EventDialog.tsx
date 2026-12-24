import { useEffect, useId, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ColorItemPicker } from "../../components/ColorItemPicker";
import { RecurrenceFields } from "../../components/RecurrenceFields";
import { ReminderFields } from "../../components/ReminderFields";
import { useToast } from "../../components/toast/ToastProvider";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Field, TextArea, TextInput } from "../../components/ui/fields";
import { eventCategoriesRepository } from "../../data/colorListRepository";
import { eventsRepository, type EditScope, type EventOccurrence } from "../../data/eventsRepository";
import { useEventCategories } from "../../data/useQuery";
import { systemTimeZone } from "../../lib/time";
import { eventFromForm, formFromDraft, formFromEvent, moveStart, setAllDay, validateEventForm, type EventDraft, type EventForm, type EventFormError } from "./eventForm";
import { ScopeDialog } from "./ScopeDialog";

interface EventDialogProps {
  /** Existing event to edit; omit to create one from `draft`. */
  eventId?: string;
  /** Which occurrence of a recurring event is edited. */
  occurrenceDate?: string | null;
  draft?: EventDraft;
  onClose: () => void;
}

export function EventDialog({ eventId, occurrenceDate = null, draft, onClose }: EventDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const categories = useEventCategories();
  const timeZone = systemTimeZone();
  const [form, setForm] = useState<EventForm | null>(() => (eventId ? null : formFromDraft(draft ?? {}, timeZone)));
  const initial = useRef(form);
  const [original, setOriginal] = useState<EventOccurrence | null>(null);
  // The user changed the rule itself, not just a date it is described from.
  const [ruleTouched, setRuleTouched] = useState(false);
  const [asking, setAsking] = useState<"edit" | "delete" | null>(null);
  const [error, setError] = useState<EventFormError | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const ids = { title: useId(), start: useId(), end: useId(), location: useId(), description: useId(), error: useId() };

  useEffect(() => {
    if (!eventId) return;
    eventsRepository.get(eventId, occurrenceDate).then((e) => {
      if (!e) return onClose();
      initial.current = formFromEvent(e, timeZone);
      setOriginal(e);
      setForm(initial.current);
    });
  }, [eventId, occurrenceDate, timeZone, onClose]);

  if (!form) return null;

  const update = (patch: Partial<EventForm>) => {
    const next = { ...form, ...patch };
    setForm(next);
    if (showErrors) setError(validateEventForm(next, timeZone));
  };

  const recurring = original?.rrule ? original : null;
  // Set for every occurrence opened from a list or the calendar; the first one stands for the series otherwise.
  const editedDate = occurrenceDate ?? initial.current?.startDate ?? "";
  const dirty = JSON.stringify(form) !== JSON.stringify(initial.current);

  const save = async () => {
    const problem = validateEventForm(form, timeZone);
    if (problem) {
      setError(problem);
      setShowErrors(true);
      if (problem !== "neverHappens") document.getElementById(problem === "titleRequired" ? ids.title : ids.end)?.focus();
      return;
    }
    if (recurring) {
      if (dirty) setAsking("edit");
      else onClose();
      return;
    }
    const input = eventFromForm(form, timeZone);
    if (eventId) await eventsRepository.update(eventId, input);
    else await eventsRepository.create(input);
    onClose();
  };

  const saveScope = async (scope: EditScope) => {
    const { rrule, ...fields } = eventFromForm(form, timeZone);
    await eventsRepository.updateOccurrence(eventId!, editedDate, ruleTouched ? { ...fields, rrule } : fields, scope);
    onClose();
  };

  const removeScope = async (scope: EditScope) => {
    const undo = await eventsRepository.removeOccurrence(eventId!, editedDate, scope);
    toast.deleted(t(scope === "this" ? "calendar.deleted" : "calendar.deletedMany"), undo);
    onClose();
  };

  const remove = async () => {
    if (!eventId) return;
    if (recurring) return setAsking("delete");
    await eventsRepository.remove(eventId);
    toast.deleted(t("calendar.deleted"), () => eventsRepository.restore(eventId));
    onClose();
  };

  const titleError = showErrors && error === "titleRequired";
  const orderError = showErrors && error === "endBeforeStart";

  return (
    <Dialog
      title={eventId ? t("calendar.editEvent") : t("calendar.newEvent")}
      onClose={onClose}
      onSubmit={save}
      dirty={dirty}
      width="lg"
      footer={
        <>
          {eventId && (
            <Button variant="danger" icon={Trash2} onClick={remove}>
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
        <Field label={t("common.title")} htmlFor={ids.title} error={titleError ? t("common.titleRequired") : undefined} errorId={ids.error}>
          <TextInput
            id={ids.title}
            name="title"
            value={form.title}
            autoFocus={!eventId}
            placeholder={t("calendar.titlePlaceholder")}
            aria-invalid={titleError}
            aria-describedby={titleError ? ids.error : undefined}
            onChange={(e) => update({ title: e.target.value })}
          />
        </Field>

        <label className="flex w-fit cursor-pointer items-center gap-2 font-medium">
          <input type="checkbox" className="ui-checkbox" checked={form.allDay} onChange={(e) => update(setAllDay(form, e.target.checked))} />
          {t("calendar.allDay")}
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("calendar.start")} htmlFor={ids.start}>
            <div className="flex gap-2">
              <TextInput
                id={ids.start}
                type="date"
                required
                value={form.startDate}
                onChange={(e) => e.target.value && update(moveStart(form, e.target.value, form.startTime, timeZone))}
              />
              {!form.allDay && (
                <TextInput
                  type="time"
                  required
                  aria-label={t("calendar.startTime")}
                  className="w-32"
                  value={form.startTime}
                  onChange={(e) => e.target.value && update(moveStart(form, form.startDate, e.target.value, timeZone))}
                />
              )}
            </div>
          </Field>
          <Field label={t("calendar.end")} htmlFor={ids.end} error={orderError ? t("calendar.endBeforeStart") : undefined} errorId={`${ids.error}-end`}>
            <div className="flex gap-2">
              <TextInput
                id={ids.end}
                type="date"
                required
                value={form.endDate}
                aria-invalid={orderError}
                aria-describedby={orderError ? `${ids.error}-end` : undefined}
                onChange={(e) => e.target.value && update({ endDate: e.target.value })}
              />
              {!form.allDay && (
                <TextInput
                  type="time"
                  required
                  aria-label={t("calendar.endTime")}
                  className="w-32"
                  value={form.endTime}
                  aria-invalid={orderError}
                  onChange={(e) => e.target.value && update({ endTime: e.target.value })}
                />
              )}
            </div>
          </Field>
        </div>

        <RecurrenceFields
          value={form.recurrence}
          startDate={form.startDate}
          storedRule={recurring && !ruleTouched && form.startDate === initial.current?.startDate ? recurring.rrule : undefined}
          error={showErrors && error === "neverHappens" ? t("recurrence.neverHappens") : undefined}
          onChange={(recurrence) => {
            setRuleTouched(true);
            update({ recurrence });
          }}
        />

        <ReminderFields value={form.reminders} allDay={form.allDay} onChange={(reminders) => update({ reminders })} />

        <div className="grid grid-cols-1 gap-1.5">
          <span className="text-sm font-semibold">{t("calendar.category")}</span>
          <ColorItemPicker
            label={t("calendar.category")}
            items={categories}
            selected={form.categoryId ? [form.categoryId] : []}
            onChange={(selected) => update({ categoryId: selected[0] ?? null })}
            noneLabel={t("calendar.noCategory")}
            createTitle={t("calendar.newCategory")}
            onCreate={(input) => eventCategoriesRepository.create(input)}
          />
        </div>

        <Field label={t("calendar.location")} htmlFor={ids.location}>
          <TextInput id={ids.location} name="location" value={form.location} onChange={(e) => update({ location: e.target.value })} />
        </Field>

        <Field label={t("common.description")} htmlFor={ids.description}>
          <TextArea id={ids.description} name="description" value={form.description} onChange={(e) => update({ description: e.target.value })} />
        </Field>
      </div>
      {asking && (
        <ScopeDialog
          action={asking}
          allowThis={asking === "delete" || !ruleTouched}
          onSelect={asking === "edit" ? saveScope : removeScope}
          onClose={() => setAsking(null)}
        />
      )}
    </Dialog>
  );
}
