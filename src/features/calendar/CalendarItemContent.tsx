import { Flag } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { TaskBlock } from "../../data/timeBlocksRepository";
import { useCompleteTask } from "../tasks/useCompleteTask";

/** Inside of a time block on the calendar: the task can be checked off right there. */
export function BlockContent({ block, timeText, short }: { block: Pick<TaskBlock, "taskId" | "title" | "done">; timeText: string; short: boolean }) {
  const { t } = useTranslation();
  const completeTask = useCompleteTask();
  return (
    <span className="flex max-w-full min-w-0 items-start gap-1 pl-0.5 text-xs">
      <input
        type="checkbox"
        className="ui-checkbox mt-px size-3.5!"
        checked={block.done}
        aria-label={t("tasks.markDone", { title: block.title })}
        onChange={(e) => completeTask(block.taskId, e.target.checked)}
      />
      <span className={`min-w-0 ${short ? "flex gap-1.5" : ""}`}>
        <span className={`block font-bold ${short ? "truncate" : "break-words"} ${block.done ? "line-through opacity-75" : ""}`}>{block.title}</span>
        {timeText && <span className="block shrink-0 tabular-nums">{timeText}</span>}
      </span>
    </span>
  );
}

/** Marks the day a task is due. */
export function DueContent({ title, done }: { title: string; done: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="flex min-w-0 items-center gap-1 px-1 text-xs">
      <Flag size={12} strokeWidth={2.6} aria-hidden="true" className="shrink-0 fill-current" />
      <span className="sr-only">{t("blocks.deadline")}: </span>
      <span className={`truncate font-bold ${done ? "line-through opacity-75" : ""}`}>{title}</span>
    </span>
  );
}
