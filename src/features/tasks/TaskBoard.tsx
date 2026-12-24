import { memo, useMemo, useRef, useState } from "react";
import { CollisionPriority } from "@dnd-kit/abstract";
import { Accessibility, KeyboardSensor, PointerSensor, type DragDropManagerInput, type DragEndEvent, type DragOverEvent, type DragStartEvent } from "@dnd-kit/dom";
import { move } from "@dnd-kit/helpers";
import { DragDropProvider, useDroppable, type DragDropEventHandlers } from "@dnd-kit/react";
import { useSortable } from "@dnd-kit/react/sortable";
import { GripVertical, Pencil, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, IconButton } from "../../components/ui/Button";
import type { ColorItem } from "../../data/colorListRepository";
import { isDoneStatus, type TaskStatus } from "../../data/taskStatusesRepository";
import { tasksRepository, type Task } from "../../data/tasksRepository";
import { useSheet } from "../../theme/useSheet";
import { boardColumns, placeOf, type BoardColumns } from "./boardModel";
import { StatusDialog } from "./StatusDialog";
import { PlainTaskMeta, PriorityFlag, TaskMeta } from "./TaskMeta";
import { useCompleteTask } from "./useCompleteTask";
import { useStatusName } from "./useStatusName";

const DONE_PAGE = 20;

interface TaskBoardProps {
  /** Filtered tasks, open and completed. */
  tasks: Task[];
  statuses: TaskStatus[];
  projects: Map<string, ColorItem>;
  tags: Map<string, ColorItem>;
  today: string;
  hideProject: boolean;
  onOpen: (id: string) => void;
  onAdd: (statusId: string) => void;
}

const sensors = [
  // The whole card can be dragged with a mouse, except its checkbox. Buttons still get their clicks.
  PointerSensor.configure({
    activatorElements: (source) => [source.element, source.handle],
    preventActivation: (event) => event.target instanceof Element && event.target.closest("input") !== null,
  }),
  KeyboardSensor,
];

export function TaskBoard({ tasks, statuses, projects, tags, today, hideProject, onOpen, onAdd }: TaskBoardProps) {
  const { t } = useTranslation();
  const statusName = useStatusName();
  const completeTask = useCompleteTask();
  const [doneLimit, setDoneLimit] = useState(DONE_PAGE);
  const [editing, setEditing] = useState<{ status?: TaskStatus } | null>(null);
  const byId = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);
  const doneId = statuses.find(isDoneStatus)?.id;

  const all = useMemo(() => boardColumns(tasks, statuses), [tasks, statuses]);
  const stored = useMemo(() => (doneId ? { ...all, [doneId]: all[doneId].slice(0, doneLimit) } : all), [all, doneId, doneLimit]);

  // While a card is dragged and until its new place is saved and loaded, the board shows `moved`.
  // `base` is the data it covers: once newer tasks arrive, they are shown instead.
  const [moved, setMoved] = useState<{ columns: BoardColumns; base: Task[] | "saving" } | null>(null);
  const columns = moved && (moved.base === "saving" || moved.base === tasks) ? moved.columns : stored;
  const latest = useRef({ columns, tasks });
  latest.current = { columns, tasks };

  const onDragOver: DragDropEventHandlers["onDragOver"] = (event) => {
    const next = move(latest.current.columns, event);
    if (next === latest.current.columns) return;
    latest.current.columns = next;
    setMoved({ columns: next, base: tasks });
  };

  const onDragEnd: DragDropEventHandlers["onDragEnd"] = async (event) => {
    const id = String(event.operation.source?.id ?? "");
    const shown = latest.current.columns;
    const place = placeOf(shown, id);
    const from = placeOf(stored, id);
    const task = byId.get(id);
    const same = place?.statusId === from?.statusId && (place?.statusId === doneId || (place?.beforeId === from?.beforeId && place?.afterId === from?.afterId));
    if (event.canceled || !place || !task || same) return setMoved(null);

    setMoved({ columns: shown, base: "saving" });
    try {
      if (place.statusId === doneId) {
        await completeTask(id, true);
      } else {
        await tasksRepository.moveOnBoard(id, place.statusId, place.beforeId, place.afterId);
        if (task.completedAt !== null) await completeTask(id, false);
      }
      setMoved({ columns: shown, base: latest.current.tasks });
    } catch (err) {
      console.error(err);
      setMoved(null);
    }
  };

  const plugins = useMemo<DragDropManagerInput["plugins"]>(() => {
    const titleOf = (id: unknown) => latest.current.tasks.find((task) => task.id === id)?.title ?? "";
    const columnOf = (id: unknown) => {
      const status = statuses.find((s) => s.id === placeOf(latest.current.columns, String(id))?.statusId);
      return status ? statusName(status) : "";
    };
    const accessibility = Accessibility.configure({
      screenReaderInstructions: { draggable: t("board.dragHelp") },
      announcements: {
        dragstart: ({ operation: { source } }: DragStartEvent) => (source ? t("board.dragStart", { title: titleOf(source.id) }) : undefined),
        dragover: ({ operation: { source } }: DragOverEvent) => (source ? t("board.dragOver", { title: titleOf(source.id), column: columnOf(source.id) }) : undefined),
        dragend: ({ operation: { source }, canceled }: DragEndEvent) =>
          source ? (canceled ? t("board.dragCancel") : t("board.dragEnd", { title: titleOf(source.id), column: columnOf(source.id) })) : undefined,
      },
    });
    return (defaults) => [...defaults.filter((p) => p !== Accessibility), accessibility];
  }, [t, statuses, statusName]);

  return (
    <>
      <DragDropProvider sensors={sensors} plugins={plugins} onDragOver={onDragOver} onDragEnd={onDragEnd}>
        <div className="-mt-1 flex justify-end">
          <Button variant="ghost" size="sm" icon={Plus} onClick={() => setEditing({})}>
            {t("board.newColumn")}
          </Button>
        </div>
        <div className="ui-board flex items-stretch gap-3 overflow-x-auto pb-1">
          {statuses.map((status) => (
            <Column
              key={status.id}
              id={status.id}
              name={statusName(status)}
              count={all[status.id]?.length ?? 0}
              onEdit={() => setEditing({ status })}
              onAdd={status.id === doneId ? undefined : () => onAdd(status.id)}
              onShowMore={status.id === doneId && all[status.id].length > doneLimit ? () => setDoneLimit(doneLimit + DONE_PAGE) : undefined}
            >
              {(columns[status.id] ?? []).map((id, index) => {
                const task = byId.get(id);
                return task && <BoardCard key={id} task={task} index={index} column={status.id} today={today} projects={projects} tags={tags} hideProject={hideProject} onOpen={onOpen} />;
              })}
            </Column>
          ))}
        </div>
      </DragDropProvider>
      {editing && <StatusDialog status={editing.status} statuses={statuses} onClose={() => setEditing(null)} />}
    </>
  );
}

interface ColumnProps {
  id: string;
  name: string;
  count: number;
  onEdit: () => void;
  onAdd?: () => void;
  onShowMore?: () => void;
  children: React.ReactNode;
}

function Column({ id, name, count, onEdit, onAdd, onShowMore, children }: ColumnProps) {
  const { t } = useTranslation();
  // Cards win over the column itself, so it only matters for the empty space.
  const { ref, isDropTarget } = useDroppable({ id, type: "column", accept: "task", collisionPriority: CollisionPriority.Low });
  return (
    <section ref={ref} aria-label={name} className="ui-board-column flex min-w-52 flex-1 basis-0 flex-col p-2.5" data-drop-target={isDropTarget || undefined}>
      <header className="mb-2 flex items-center gap-1 pl-1.5">
        <h2 className="min-w-0 truncate text-sm font-bold">{name}</h2>
        <span className="ml-1 text-sm text-ink-muted tabular-nums">{count}</span>
        <span className="flex-1" />
        <IconButton icon={Pencil} size={14} label={t("tasks.editNamed", { name })} onClick={onEdit} />
        {onAdd && <IconButton icon={Plus} size={16} label={t("board.addTask", { name })} onClick={onAdd} />}
      </header>
      <ul className="grid min-h-24 grid-cols-1 flex-1 content-start gap-2">{children}</ul>
      {onShowMore && (
        <Button variant="ghost" size="sm" className="mt-2" onClick={onShowMore}>
          {t("board.showMore")}
        </Button>
      )}
    </section>
  );
}

interface BoardCardProps {
  task: Task;
  index: number;
  column: string;
  today: string;
  projects: Map<string, ColorItem>;
  tags: Map<string, ColorItem>;
  hideProject: boolean;
  onOpen: (id: string) => void;
}

const BoardCard = memo(function BoardCard({ task, index, column, today, projects, tags, hideProject, onOpen }: BoardCardProps) {
  const { t } = useTranslation();
  const completeTask = useCompleteTask();
  const sheet = useSheet();
  const { ref, handleRef, isDragging } = useSortable({ id: task.id, index, group: column, type: "task", accept: "task" });
  const done = task.completedAt !== null;
  return (
    <li ref={ref} className={`ui-board-card group relative flex items-start gap-2.5 p-2.5 ${isDragging ? "cursor-grabbing" : "cursor-grab"}`}>
      <input
        type="checkbox"
        className="ui-checkbox"
        checked={done}
        aria-label={t("tasks.markDone", { title: task.title })}
        onChange={(e) => completeTask(task.id, e.target.checked)}
      />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onOpen(task.id)}
          className={`line-clamp-3 w-full cursor-pointer text-left text-sm font-medium break-words ${done ? "text-ink-muted line-through" : ""}`}
        >
          {task.title}
        </button>
        {sheet ? (
          <PlainTaskMeta task={task} today={today} projects={projects} tags={tags} hideProject={hideProject} showDate />
        ) : (
          <TaskMeta task={task} today={today} projects={projects} tags={tags} hideProject={hideProject} />
        )}
      </div>
      <PriorityFlag priority={task.priority} plain={sheet} />
      <button
        ref={handleRef}
        type="button"
        aria-label={t("board.dragCard", { title: task.title })}
        className="absolute right-1 bottom-1 cursor-grab rounded-tile bg-surface p-0.5 text-ink-muted opacity-0 transition-[opacity] duration-150 ease-out group-hover:opacity-100 focus-visible:opacity-100"
      >
        <GripVertical size={16} strokeWidth={2.4} aria-hidden="true" />
      </button>
    </li>
  );
});
