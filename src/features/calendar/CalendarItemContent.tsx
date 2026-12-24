import { Check, Dumbbell, Flag, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { TaskBlock } from "../../data/timeBlocksRepository";
import type { WorkoutStatus } from "../../lib/workouts";
import { useCompleteTask } from "../tasks/useCompleteTask";

/** An event: the name leads, the time is quieter. */
export function EventContent({ title, timeText, short }: { title: string; timeText: string; short: boolean }) {
  return (
    <span className={`w-full min-w-0 px-0.5 text-xs ${short ? "flex gap-1.5" : ""}`}>
      {timeText && <span className="block shrink-0 tabular-nums">{timeText}</span>}
      <span className={`block font-semibold ${short ? "truncate" : "break-words"}`}>{title}</span>
    </span>
  );
}

/** In a tall item the time starts under the icon, so that it fits into one line of a narrow day. */
const timeClass = (short: boolean) => `block shrink-0 tabular-nums ${short ? "" : "-ml-4.5 whitespace-nowrap"}`;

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
        <span className={`block font-semibold ${short ? "truncate" : "break-words"}`}>{block.title}</span>
        {timeText && <span className={timeClass(short)}>{timeText}</span>}
      </span>
    </span>
  );
}

/** A workout, with a mark once it is done or missed. */
export function WorkoutContent({ title, timeText, short, status }: { title: string; timeText: string; short: boolean; status: WorkoutStatus }) {
  const { t } = useTranslation();
  const Mark = status === "done" ? Check : X;
  return (
    <span className="flex w-full min-w-0 items-start gap-1 px-0.5 text-xs">
      <Dumbbell size={13} strokeWidth={2.6} role="img" aria-label={t("workouts.workout")} className="ui-fc-workout-icon mt-px shrink-0" />
      <span className={`min-w-0 flex-1 ${short ? "flex gap-1.5" : ""}`}>
        <span className={`block font-semibold ${short ? "truncate" : "break-words"}`}>{title}</span>
        {timeText && <span className={timeClass(short)}>{timeText}</span>}
      </span>
      {status !== "planned" && <Mark size={13} strokeWidth={3} role="img" aria-label={t(`workouts.status.${status}`)} className={`mt-px shrink-0 ${status === "done" ? "text-success" : "text-danger"}`} />}
    </span>
  );
}

/** Marks the day a task is due. */
export function DueContent({ title, done }: { title: string; done: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="flex min-w-0 items-center gap-1 px-1 text-xs">
      {done ? <Check size={12} strokeWidth={3} aria-hidden="true" className="shrink-0" /> : <Flag size={12} strokeWidth={2.6} aria-hidden="true" className="shrink-0 fill-current" />}
      <span className="sr-only">{t(done ? "tasks.completed" : "blocks.deadline")}: </span>
      <span className="truncate font-semibold">{title}</span>
    </span>
  );
}
