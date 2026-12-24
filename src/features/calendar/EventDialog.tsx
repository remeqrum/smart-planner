import { useEffect, useId, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ColorItemPicker } from "../../components/ColorItemPicker";
import { useToast } from "../../components/toast/ToastProvider";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Field, TextArea, TextInput } from "../../components/ui/fields";
import { eventCategoriesRepository } from "../../data/colorListRepository";
import { eventsRepository } from "../../data/eventsRepository";
import { useEventCategories } from "../../data/useQuery";
import { systemTimeZone } from "../../lib/time";
import { eventFromForm, formFromDraft, formFromEvent, moveStart, validateEventForm, type EventDraft, type EventForm, type EventFormError } from "./eventForm";

interface EventDialogProps {
  /** Existing event to edit; omit to create one from `draft`. */
  eventId?: string;
  draft?: EventDraft;
  onClose: () => void;
}

export function EventDialog({ eventId, draft, onClose }: EventDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const categories = useEventCategories();
  const timeZone = systemTimeZone();
  const [form, setForm] = useState<EventForm | null>(() => (eventId ? null : formFromDraft(draft ?? {}, timeZone)));
  const initial = useRef(form);
  const [error, setError] = useState<EventFormError | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const ids = { title: useId(), start: useId(), end: useId(), location: useId(), description: useId(), error: useId() };

  useEffect(() => {
    if (!eventId) return;
    eventsRepository.get(eventId).then((e) => {
      if (!e) return onClose();
      initial.current = formFromEvent(e, timeZone);
      setForm(initial.current);
    });
  }, [eventId, timeZone, onClose]);

  if (!form) return null;

  const update = (patch: Partial<EventForm>) => {
    const next = { ...form, ...patch };
    setForm(next);
    if (showErrors) setError(validateEventForm(next, timeZone));
  };

  const save = async () => {
    const problem = validateEventForm(form, timeZone);
    if (problem) {
      setError(problem);
      setShowErrors(true);
      document.getElementById(problem === "titleRequired" ? ids.title : ids.end)?.focus();
      return;
    }
    const input = eventFromForm(form, timeZone);
    if (eventId) await eventsRepository.update(eventId, input);
    else await eventsRepository.create(input);
    onClose();
  };

  const remove = async () => {
    if (!eventId) return;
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
      dirty={JSON.stringify(form) !== JSON.stringify(initial.current)}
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

        <label className="flex w-fit cursor-pointer items-center gap-2 font-bold">
          <input type="checkbox" className="ui-checkbox" checked={form.allDay} onChange={(e) => update({ allDay: e.target.checked })} />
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

        <div className="grid grid-cols-1 gap-1.5">
          <span className="text-sm font-bold">{t("calendar.category")}</span>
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
    </Dialog>
  );
}
