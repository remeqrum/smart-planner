import { useState } from "react";
import { ExternalLink, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../app/editors";
import { useToast } from "../../components/toast/ToastProvider";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { timeBlocksRepository, type TaskBlock } from "../../data/timeBlocksRepository";
import { systemTimeZone } from "../../lib/time";
import { BlockFields } from "../tasks/BlockFields";
import { blockFormFrom, blockTimes, isValidBlock, newBlockForm } from "../tasks/blockForm";
import { useCompleteTask } from "../tasks/useCompleteTask";

/** An existing block, or a task to plan on a day. */
export type BlockTarget = { block: TaskBlock } | { task: { id: string; title: string }; date?: string };

/** Time, completion and deletion of one time block. */
export function BlockDialog({ target, onClose }: { target: BlockTarget; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const editors = useEditors();
  const completeTask = useCompleteTask();
  const timeZone = systemTimeZone();
  const block = "block" in target ? target.block : null;
  const task = "block" in target ? { id: target.block.taskId, title: target.block.title } : target.task;
  const [initial] = useState(() => (block ? blockFormFrom(block, timeZone) : newBlockForm(timeZone, "date" in target ? target.date : undefined)));
  const [form, setForm] = useState(initial);
  const [done, setDone] = useState(block?.done ?? false);
  const [showError, setShowError] = useState(false);
  const timeChanged = JSON.stringify(form) !== JSON.stringify(initial);

  const save = async () => {
    if (!isValidBlock(form)) return setShowError(true);
    if (!block) await timeBlocksRepository.create({ taskId: task.id, ...blockTimes(form, timeZone) });
    else if (timeChanged) await timeBlocksRepository.move(block.id, blockTimes(form, timeZone));
    if (block && done !== block.done) await completeTask(task.id, done);
    onClose();
  };

  const remove = async (id: string) => {
    await timeBlocksRepository.remove(id);
    toast.deleted(t("blocks.deleted"), () => timeBlocksRepository.restore(id));
    onClose();
  };

  return (
    <Dialog
      title={t(block ? "blocks.block" : "blocks.new")}
      onClose={onClose}
      onSubmit={save}
      dirty={timeChanged || done !== (block?.done ?? false)}
      footer={
        <>
          {block && (
            <Button variant="danger" icon={Trash2} onClick={() => remove(block.id)}>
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
        <div className="flex items-start gap-3">
          {block && <input type="checkbox" className="ui-checkbox mt-0.5" checked={done} aria-label={t("tasks.markDone", { title: task.title })} onChange={(e) => setDone(e.target.checked)} />}
          <p className={`min-w-0 flex-1 font-medium break-words ${done ? "text-ink-muted line-through" : ""}`}>{task.title}</p>
          <Button
            size="sm"
            variant="ghost"
            icon={ExternalLink}
            onClick={() => {
              onClose();
              editors.openTask(task.id);
            }}
          >
            {t("blocks.openTask")}
          </Button>
        </div>
        <BlockFields value={form} onChange={setForm} showError={showError} />
      </div>
    </Dialog>
  );
}
