import { useEffect, useId, useRef, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ColorItemPicker } from "../../components/ColorItemPicker";
import { RecurrenceFields } from "../../components/RecurrenceFields";
import { useToast } from "../../components/toast/ToastProvider";
import { Button, IconButton } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Field, TextArea, TextInput } from "../../components/ui/fields";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { projectsRepository, tagsRepository } from "../../data/colorListRepository";
import { tasksRepository, type ChecklistItem, type Priority, type Task } from "../../data/tasksRepository";
import { useProjects, useTags } from "../../data/useQuery";
import { buildRule, defaultRecurrence, moveRecurrence, occurrenceOnOrAfter } from "../../lib/recurrence";
import { systemTimeZone } from "../../lib/time";
import { useCompleteTask } from "./useCompleteTask";
import { formFromDraft, formFromTask, taskInputFromForm, type TaskDraft, type TaskForm } from "./taskForm";

interface TaskDialogProps {
  /** Existing task to edit; omit to create one from `draft`. */
  taskId?: string;
  draft?: TaskDraft;
  onClose: () => void;
}

/** A checklist row in the dialog: `id` is set for items already saved. */
interface DraftItem {
  key: string;
  id?: string;
  title: string;
  done: boolean;
}

const PRIORITIES: readonly Priority[] = [0, 1, 2, 3];

export function TaskDialog({ taskId, draft, onClose }: TaskDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const projects = useProjects();
  const tags = useTags();
  const timeZone = systemTimeZone();
  const [form, setForm] = useState<TaskForm | null>(() => (taskId ? null : formFromDraft(draft)));
  const initial = useRef(form);
  const [items, setItems] = useState<DraftItem[]>([]);
  const savedItems = useRef<ChecklistItem[]>([]);
  const savedCompleted = useRef(false);
  const completeTask = useCompleteTask();
  const [original, setOriginal] = useState<Task | null>(null);
  const [ruleTouched, setRuleTouched] = useState(false);
  const [newItem, setNewItem] = useState("");
  const [showError, setShowError] = useState(false);
  const ids = { title: useId(), description: useId(), due: useId(), error: useId(), newItem: useId() };

  useEffect(() => {
    if (!taskId) return;
    Promise.all([tasksRepository.get(taskId), tasksRepository.listChecklist(taskId)]).then(([task, checklist]) => {
      if (!task) return onClose();
      const loaded = formFromTask(task, timeZone);
      initial.current = loaded;
      setOriginal(task);
      setForm(loaded);
      savedCompleted.current = loaded.completed;
      savedItems.current = checklist;
      setItems(checklist.map((c) => ({ key: c.id, id: c.id, title: c.title, done: c.done })));
    });
  }, [taskId, timeZone, onClose]);

  if (!form) return null;

  const update = (patch: Partial<TaskForm>) => setForm({ ...form, ...patch });
  const titleInvalid = form.title.trim() === "";
  const newRule = form.dueDate ? buildRule(form.recurrence, form.dueDate) : null;
  const neverHappens = newRule !== null && !occurrenceOnOrAfter(newRule, form.dueDate, form.dueDate);
  const setDueDate = (dueDate: string) =>
    update({
      dueDate,
      dueTime: dueDate ? form.dueTime : "",
      recurrence: dueDate && form.dueDate ? moveRecurrence(form.recurrence, form.dueDate, dueDate) : dueDate && !ruleTouched && !original?.rrule ? defaultRecurrence(dueDate) : form.recurrence,
    });

  const addItem = () => {
    if (newItem.trim() === "") return;
    setItems([...items, { key: crypto.randomUUID(), title: newItem.trim(), done: false }]);
    setNewItem("");
  };

  const saveChecklist = async (id: string, items: DraftItem[]) => {
    const keep = new Set(items.filter((i) => i.id).map((i) => i.id));
    for (const old of savedItems.current) {
      if (!keep.has(old.id)) await tasksRepository.removeChecklistItem(old.id);
    }
    for (const item of items) {
      if (item.title.trim() === "") {
        if (item.id) await tasksRepository.removeChecklistItem(item.id);
        continue;
      }
      if (!item.id) {
        const created = await tasksRepository.addChecklistItem(id, item.title);
        if (item.done) await tasksRepository.updateChecklistItem(created.id, { done: true });
        continue;
      }
      const old = savedItems.current.find((o) => o.id === item.id);
      if (old && (old.title !== item.title.trim() || old.done !== item.done)) {
        await tasksRepository.updateChecklistItem(item.id, { title: item.title, done: item.done });
      }
    }
  };

  const save = async () => {
    if (titleInvalid) {
      setShowError(true);
      document.getElementById(ids.title)?.focus();
      return;
    }
    if (neverHappens) return setShowError(true);
    const input = taskInputFromForm(form, timeZone, original, ruleTouched);
    let id = taskId;
    if (id) {
      await tasksRepository.update(id, input);
      await tasksRepository.setTags(id, form.tagIds);
    } else {
      id = (await tasksRepository.create(input, form.tagIds)).id;
    }
    // A typed but not yet added checklist item is kept too.
    const pending = newItem.trim() ? [{ key: "pending", title: newItem.trim(), done: false }] : [];
    await saveChecklist(id, [...items, ...pending]);
    if (form.completed !== savedCompleted.current) await completeTask(id, form.completed);
    onClose();
  };

  const remove = async () => {
    if (!taskId) return;
    await tasksRepository.remove(taskId);
    toast.deleted(t("tasks.deleted"), () => tasksRepository.restore(taskId));
    onClose();
  };

  const showTitleError = showError && titleInvalid;
  const checklistKey = (list: { id?: string; title: string; done: boolean }[]) => JSON.stringify(list.map((i) => [i.id, i.title, i.done]));
  const dirty =
    JSON.stringify(form) !== JSON.stringify(initial.current) || checklistKey(items) !== checklistKey(savedItems.current) || newItem.trim() !== "";

  return (
    <Dialog
      title={taskId ? t("tasks.editTask") : t("tasks.newTask")}
      onClose={onClose}
      onSubmit={save}
      dirty={dirty}
      width="lg"
      footer={
        <>
          {taskId && (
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
        <Field label={t("common.title")} htmlFor={ids.title} error={showTitleError ? t("common.titleRequired") : undefined} errorId={ids.error}>
          <TextInput
            id={ids.title}
            name="title"
            value={form.title}
            autoFocus={!taskId}
            placeholder={t("tasks.titlePlaceholder")}
            aria-invalid={showTitleError}
            aria-describedby={showTitleError ? ids.error : undefined}
            onChange={(e) => update({ title: e.target.value })}
          />
        </Field>

        {taskId && (
          <label className="flex w-fit cursor-pointer items-center gap-2 font-bold">
            <input type="checkbox" className="ui-checkbox" checked={form.completed} onChange={(e) => update({ completed: e.target.checked })} />
            {t("tasks.completed")}
          </label>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("tasks.due")} htmlFor={ids.due}>
            <div className="flex gap-2">
              <TextInput id={ids.due} type="date" value={form.dueDate} onChange={(e) => setDueDate(e.target.value)} />
              {form.dueDate && (
                <TextInput type="time" className="w-32" aria-label={t("tasks.dueTime")} value={form.dueTime} onChange={(e) => update({ dueTime: e.target.value })} />
              )}
            </div>
          </Field>
          <div className="grid content-start gap-1.5">
            <span className="text-sm font-bold">{t("tasks.priority")}</span>
            <SegmentedControl
              label={t("tasks.priority")}
              value={form.priority}
              onChange={(priority) => update({ priority })}
              options={PRIORITIES.map((p) => ({ value: p, label: t(`tasks.priorities.${p}`) }))}
            />
          </div>
        </div>

        {form.dueDate && (
          <RecurrenceFields
            value={form.recurrence}
            startDate={form.dueDate}
            storedRule={!ruleTouched && form.dueDate === original?.dueDate ? original.rrule : undefined}
            error={showError && neverHappens ? t("recurrence.neverHappens") : undefined}
            onChange={(recurrence) => {
              setRuleTouched(true);
              update({ recurrence });
            }}
          />
        )}

        <div className="grid grid-cols-1 gap-1.5">
          <span className="text-sm font-bold">{t("tasks.project")}</span>
          <ColorItemPicker
            label={t("tasks.project")}
            items={projects}
            selected={form.projectId ? [form.projectId] : []}
            onChange={(selected) => update({ projectId: selected[0] ?? null })}
            noneLabel={t("tasks.inbox")}
            createTitle={t("tasks.newProject")}
            onCreate={(input) => projectsRepository.create(input)}
          />
        </div>

        <div className="grid grid-cols-1 gap-1.5">
          <span className="text-sm font-bold">{t("tasks.tags")}</span>
          <ColorItemPicker
            label={t("tasks.tags")}
            items={tags}
            selected={form.tagIds}
            onChange={(tagIds) => update({ tagIds })}
            multiple
            createTitle={t("tasks.newTag")}
            onCreate={(input) => tagsRepository.create(input)}
          />
        </div>

        <fieldset className="grid gap-2">
          <legend className="mb-1.5 text-sm font-bold">{t("tasks.checklist")}</legend>
          {items.map((item, index) => (
            <div key={item.key} className="flex items-center gap-2">
              <input
                type="checkbox"
                className="ui-checkbox"
                aria-label={item.title || t("tasks.checklistItem")}
                checked={item.done}
                onChange={(e) => setItems(items.map((it, i) => (i === index ? { ...it, done: e.target.checked } : it)))}
              />
              <TextInput
                aria-label={t("tasks.checklistItem")}
                value={item.title}
                className={`py-1.5 ${item.done ? "text-ink-muted line-through" : ""}`}
                onChange={(e) => setItems(items.map((it, i) => (i === index ? { ...it, title: e.target.value } : it)))}
              />
              <IconButton icon={X} label={t("tasks.removeItem")} onClick={() => setItems(items.filter((_, i) => i !== index))} />
            </div>
          ))}
          <div className="flex items-center gap-2">
            <TextInput
              id={ids.newItem}
              aria-label={t("tasks.addItem")}
              placeholder={t("tasks.addItemPlaceholder")}
              value={newItem}
              className="py-1.5"
              onChange={(e) => setNewItem(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addItem();
                }
              }}
            />
            <IconButton icon={Plus} label={t("tasks.addItem")} onClick={addItem} />
          </div>
        </fieldset>

        <Field label={t("common.description")} htmlFor={ids.description}>
          <TextArea id={ids.description} name="description" value={form.description} onChange={(e) => update({ description: e.target.value })} />
        </Field>
      </div>
    </Dialog>
  );
}
