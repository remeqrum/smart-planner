import { memo } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../components/toast/ToastProvider";
import { IconButton } from "../../components/ui/Button";
import type { ColorItem } from "../../data/colorListRepository";
import { tasksRepository, type Task } from "../../data/tasksRepository";
import { PlainTaskMeta, PriorityFlag, TaskMeta } from "./TaskMeta";
import { useCompleteTask } from "./useCompleteTask";

interface TaskRowProps {
  task: Task;
  today: string;
  projects: Map<string, ColorItem>;
  tags: Map<string, ColorItem>;
  onOpen: (id: string) => void;
  /** Hide the project chip when the list is already one project. */
  hideProject?: boolean;
  /** A ruled line with the details in words, for the calendar sheet. */
  plain?: boolean;
  /** In a plain line, name the day even when it is not late. */
  showDate?: boolean;
}

export const TaskRow = memo(function TaskRow({ task, today, projects, tags, onOpen, hideProject = false, plain = false, showDate = false }: TaskRowProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const completeTask = useCompleteTask();
  const done = task.completedAt !== null;

  const remove = async () => {
    await tasksRepository.remove(task.id);
    toast.deleted(t("tasks.deleted"), () => tasksRepository.restore(task.id));
  };

  return (
    <li className={`group flex items-start gap-3 py-2.5 ${plain ? "ui-sheet-row" : "rounded-control px-3 transition-[background-color] duration-150 ease-out hover:bg-surface-alt"}`}>
      <input
        type="checkbox"
        className="ui-checkbox mt-0.5"
        checked={done}
        aria-label={t("tasks.markDone", { title: task.title })}
        onChange={(e) => completeTask(task.id, e.target.checked)}
      />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onOpen(task.id)}
          className={`block max-w-full cursor-pointer truncate text-left ${plain ? "text-base/[21px] font-semibold underline-offset-3 hover:underline" : "font-medium"} ${done ? "text-ink-muted line-through" : ""}`}
        >
          {task.title}
        </button>
        {plain ? (
          <PlainTaskMeta task={task} today={today} projects={projects} tags={tags} hideProject={hideProject} showDate={showDate} />
        ) : (
          <TaskMeta task={task} today={today} projects={projects} tags={tags} hideProject={hideProject} />
        )}
      </div>
      <IconButton
        icon={Trash2}
        size={16}
        label={t("tasks.deleteTask", { title: task.title })}
        onClick={remove}
        className="-my-1 opacity-0 transition-[opacity,background-color,color] duration-150 ease-out group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
      />
      {/* As wide as an icon button, so flags stand in line with the one in the card header. */}
      <span className="grid w-7.5 shrink-0 justify-items-center">
        <PriorityFlag priority={task.priority} plain={plain} />
      </span>
    </li>
  );
});
