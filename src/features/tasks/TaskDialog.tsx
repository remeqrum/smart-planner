import { useEffect, useId, useRef, useState } from "react";
import { CalendarPlus, Plus, Trash2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ColorItemPicker } from "../../components/ColorItemPicker";
import { RecurrenceFields } from "../../components/RecurrenceFields";
import { RichTextEditor } from "../../components/RichTextEditor";
import { useToast } from "../../components/toast/ToastProvider";
import { Button, IconButton } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Field, Select, TextInput } from "../../components/ui/fields";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { attachmentsRepository, type Attachment } from "../../data/attachmentsRepository";
import { projectsRepository, tagsRepository } from "../../data/colorListRepository";
import { isDoneStatus, statusIdOf } from "../../data/taskStatusesRepository";
import { tasksRepository, type ChecklistItem, type Priority, type Task } from "../../data/tasksRepository";
import { timeBlocksRepository, type TimeBlock } from "../../data/timeBlocksRepository";
import { useProjects, useTags, useTaskStatuses } from "../../data/useQuery";
import { saveAttachment } from "../../lib/desktop";
import { buildRule, defaultRecurrence, moveRecurrence, occurrenceOnOrAfter } from "../../lib/recurrence";
import { systemTimeZone } from "../../lib/time";
import { AttachmentFields, type DraftAttachment } from "./AttachmentFields";
import { BlockFields } from "./BlockFields";
import { blockFormFrom, blockTimes, isValidBlock, newBlockForm, type BlockForm } from "./blockForm";
import { useCompleteTask } from "./useCompleteTask";
import { useStatusName } from "./useStatusName";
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

/** A time block in the dialog: `id` is set for blocks already saved. */
interface DraftBlock extends BlockForm {
  key: string;
  id?: string;
}

const attachmentDraft = (a: Attachment): DraftAttachment => ({ key: a.id, ...a });
const blockDraft = (b: TimeBlock, timeZone: string): DraftBlock => ({ key: b.id, id: b.id, ...blockFormFrom(b, timeZone) });

const PRIORITIES: readonly Priority[] = [0, 1, 2, 3];

export function TaskDialog({ taskId, draft, onClose }: TaskDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const projects = useProjects();
  const tags = useTags();
  const statuses = useTaskStatuses();
  const statusName = useStatusName();
  const timeZone = systemTimeZone();
  const [form, setForm] = useState<TaskForm | null>(() => (taskId ? null : formFromDraft(draft)));
  const initial = useRef(form);
  const [items, setItems] = useState<DraftItem[]>([]);
  const savedItems = useRef<ChecklistItem[]>([]);
  const [files, setFiles] = useState<DraftAttachment[]>([]);
  const savedFiles = useRef(files);
  const [fileError, setFileError] = useState("");
  const [blocks, setBlocks] = useState<DraftBlock[]>([]);
  const savedBlocks = useRef(blocks);
  const savedCompleted = useRef(false);
  // Set once a new task is in the database, so saving again after an error does not add it twice.
  const createdId = useRef<string | undefined>(undefined);
  const completeTask = useCompleteTask();
  const [original, setOriginal] = useState<Task | null>(null);
  const [ruleTouched, setRuleTouched] = useState(false);
  const [newItem, setNewItem] = useState("");
  const [showError, setShowError] = useState(false);
  const ids = { title: useId(), status: useId(), due: useId(), error: useId(), newItem: useId() };

  useEffect(() => {
    if (!taskId) return;
    Promise.all([
      tasksRepository.get(taskId),
      tasksRepository.listChecklist(taskId),
      attachmentsRepository.listForTask(taskId),
      timeBlocksRepository.listForTask(taskId),
    ]).then(([task, checklist, attachments, timeBlocks]) => {
      if (!task) return onClose();
      const loaded = formFromTask(task, timeZone);
      initial.current = loaded;
      setOriginal(task);
      setForm(loaded);
      savedCompleted.current = loaded.completed;
      savedItems.current = checklist;
      setItems(checklist.map((c) => ({ key: c.id, id: c.id, title: c.title, done: c.done })));
      savedFiles.current = attachments.map(attachmentDraft);
      setFiles(savedFiles.current);
      savedBlocks.current = timeBlocks.map((b) => blockDraft(b, timeZone));
      setBlocks(savedBlocks.current);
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

  // New items and blocks get their id as soon as they are stored: saving again after an error must not add them twice.
  const saveChecklist = async (id: string, items: DraftItem[]) => {
    let current = items;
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
        current = current.map((i) => (i.key === item.key ? { ...i, id: created.id } : i));
        savedItems.current = [...savedItems.current, created];
        setItems(current);
        if (item.done) await tasksRepository.updateChecklistItem(created.id, { done: true });
        continue;
      }
      const old = savedItems.current.find((o) => o.id === item.id);
      if (old && (old.title !== item.title.trim() || old.done !== item.done)) {
        await tasksRepository.updateChecklistItem(item.id, { title: item.title, done: item.done });
      }
    }
  };

  const saveFiles = async (id: string) => {
    setFileError("");
    for (const old of savedFiles.current) {
      if (!files.some((f) => f.id === old.id)) await attachmentsRepository.remove(old.id!);
    }
    let current = files;
    for (const draft of files) {
      if (!draft.file) continue;
      try {
        const stored = attachmentDraft(await attachmentsRepository.add(id, draft.file, saveAttachment));
        current = current.map((f) => (f.key === draft.key ? stored : f));
        savedFiles.current = [...savedFiles.current, stored];
      } catch (err) {
        setFileError(t("attachments.saveFailed", { name: draft.name }));
        throw err;
      } finally {
        setFiles(current);
      }
    }
  };

  const saveBlocks = async (taskId: string) => {
    let current = blocks;
    for (const old of savedBlocks.current) {
      if (!blocks.some((b) => b.id === old.id)) await timeBlocksRepository.remove(old.id!);
    }
    for (const block of blocks) {
      const old = savedBlocks.current.find((b) => b.id === block.id);
      if (!block.id) {
        const stored = { ...block, id: await timeBlocksRepository.create({ taskId, ...blockTimes(block, timeZone) }) };
        current = current.map((b) => (b.key === block.key ? stored : b));
        savedBlocks.current = [...savedBlocks.current, stored];
        setBlocks(current);
      } else if (JSON.stringify(old) !== JSON.stringify(block)) await timeBlocksRepository.move(block.id, blockTimes(block, timeZone));
    }
  };

  const save = async () => {
    if (titleInvalid) {
      setShowError(true);
      document.getElementById(ids.title)?.focus();
      return;
    }
    if (neverHappens || !blocks.every(isValidBlock)) return setShowError(true);
    const input = taskInputFromForm(form, timeZone, original, ruleTouched);
    let id = taskId ?? createdId.current;
    if (id) {
      await tasksRepository.update(id, input);
      await tasksRepository.setTags(id, form.tagIds);
    } else {
      id = createdId.current = (await tasksRepository.create(input, form.tagIds)).id;
    }
    await saveFiles(id);
    // A typed but not yet added checklist item is kept too.
    const allItems = newItem.trim() ? [...items, { key: crypto.randomUUID(), title: newItem.trim(), done: false }] : items;
    setItems(allItems);
    setNewItem("");
    await saveChecklist(id, allItems);
    await saveBlocks(id);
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
    JSON.stringify(form) !== JSON.stringify(initial.current) || checklistKey(items) !== checklistKey(savedItems.current) || newItem.trim() !== "" || files !== savedFiles.current || blocks !== savedBlocks.current;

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

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex items-center gap-2">
            <label htmlFor={ids.status} className="text-sm font-semibold">
              {t("board.column")}
            </label>
            <Select
              id={ids.status}
              className="py-1.5"
              value={statusIdOf({ statusId: form.statusId, completedAt: form.completed ? "" : null }, statuses) ?? ""}
              onChange={(e) => {
                const status = statuses.find((s) => s.id === e.target.value);
                if (status) update(isDoneStatus(status) ? { completed: true } : { completed: false, statusId: status.id });
              }}
            >
              {statuses
                .filter((s) => taskId || !isDoneStatus(s))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {statusName(s)}
                  </option>
                ))}
            </Select>
          </div>
          {taskId && (
            <label className="flex w-fit cursor-pointer items-center gap-2 font-medium">
              <input type="checkbox" className="ui-checkbox" checked={form.completed} onChange={(e) => update({ completed: e.target.checked })} />
              {t("tasks.completed")}
            </label>
          )}
        </div>

        <div className="ui-due-row grid gap-4 sm:grid-cols-2">
          <Field label={t("tasks.due")} htmlFor={ids.due}>
            <div className="flex gap-2">
              <TextInput id={ids.due} type="date" value={form.dueDate} onChange={(e) => setDueDate(e.target.value)} />
              {form.dueDate && (
                <TextInput type="time" className="w-32" aria-label={t("tasks.dueTime")} value={form.dueTime} onChange={(e) => update({ dueTime: e.target.value })} />
              )}
            </div>
          </Field>
          <div className="grid content-start gap-1.5">
            <span className="text-sm font-semibold">{t("tasks.priority")}</span>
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
          <span className="text-sm font-semibold">{t("tasks.project")}</span>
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
          <span className="text-sm font-semibold">{t("tasks.tags")}</span>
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

        <div className="grid grid-cols-1 gap-1.5">
          <span className="text-sm font-semibold">{t("common.description")}</span>
          <RichTextEditor label={t("common.description")} value={form.description} placeholder={t("tasks.descriptionPlaceholder")} onChange={(description) => update({ description })} />
        </div>

        <fieldset className="grid gap-2">
          <legend className="ui-subheading mb-1.5 text-sm font-bold">{t("tasks.checklist")}</legend>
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

        <fieldset className="grid grid-cols-1 gap-2">
          <legend className="ui-subheading mb-1.5 text-sm font-bold">{t("blocks.title")}</legend>
          {blocks.map((block) => (
            <div key={block.key} className="flex items-start gap-2">
              <BlockFields value={block} showError={showError} onChange={(value) => setBlocks(blocks.map((b) => (b.key === block.key ? { ...b, ...value } : b)))} />
              <IconButton icon={X} label={t("blocks.remove")} onClick={() => setBlocks(blocks.filter((b) => b.key !== block.key))} />
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" icon={CalendarPlus} onClick={() => setBlocks([...blocks, { key: crypto.randomUUID(), ...newBlockForm(timeZone) }])}>
              {t("blocks.add")}
            </Button>
            {blocks.length === 0 && <span className="text-sm text-ink-muted">{t("blocks.hint")}</span>}
          </div>
        </fieldset>

        <div>
          <AttachmentFields value={files} onChange={setFiles} />
          {fileError && (
            <p role="alert" className="mt-2 text-sm font-semibold text-danger">
              {fileError}
            </p>
          )}
        </div>
      </div>
    </Dialog>
  );
}
