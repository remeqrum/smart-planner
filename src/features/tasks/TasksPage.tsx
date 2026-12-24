import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Inbox, Layers, Pencil, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../app/editors";
import { ColorItemDialog } from "../../components/ColorItemDialog";
import { useToast } from "../../components/toast/ToastProvider";
import { Button, IconButton } from "../../components/ui/Button";
import { ColorDot } from "../../components/ui/ColorSwatches";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { Select, TextInput } from "../../components/ui/fields";
import { projectsRepository, tagsRepository, type ColorItem, type ColorListRepository } from "../../data/colorListRepository";
import { tasksRepository, type Priority, type Task } from "../../data/tasksRepository";
import { isDoneStatus } from "../../data/taskStatusesRepository";
import { useProjects, useQuery, useTags, useTaskStatuses } from "../../data/useQuery";
import { systemTimeZone } from "../../lib/time";
import { useToday } from "../../lib/useToday";
import { useSettings } from "../../settings/SettingsProvider";
import { useSheet } from "../../theme/useSheet";
import { TaskBoard } from "./TaskBoard";
import { TaskRow } from "./TaskRow";
import { useStatusName } from "./useStatusName";
import {
  DEFAULT_FILTER,
  filterTasks,
  groupTasks,
  sortTasks,
  type DueFilter,
  type Grouping,
  type Scope,
  type Sorting,
  type StatusFilter,
  type TaskFilter,
} from "./taskFilters";

type View = "list" | "board";
const VIEWS: View[] = ["list", "board"];
const STATUSES: StatusFilter[] = ["active", "completed", "all"];
const DUE_FILTERS: DueFilter[] = ["any", "overdue", "today", "week", "none"];
const GROUPINGS: Grouping[] = ["due", "project", "priority", "none"];
const SORTINGS: Sorting[] = ["due", "priority", "title", "created"];
const NO_TASKS: Task[] = [];

// Kept while the app runs, so coming back to Tasks shows the same view.
let lastFilter: TaskFilter = DEFAULT_FILTER;
let lastGrouping: Grouping = "due";
let lastSorting: Sorting = "due";
let lastView: View = "list";

type EditingList = { kind: "project" | "tag"; item?: ColorItem } | null;

export function TasksPage() {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const editors = useEditors();
  const toast = useToast();
  const tasks = useQuery(() => tasksRepository.list(), NO_TASKS, ["tasks", "projects", "tags"]);
  const projects = useProjects();
  const tags = useTags();
  const statuses = useTaskStatuses();
  const statusName = useStatusName();
  const [view, setViewState] = useState(lastView);
  const [filter, setFilterState] = useState(lastFilter);
  const [grouping, setGroupingState] = useState(lastGrouping);
  const [sorting, setSortingState] = useState(lastSorting);
  const [quickTitle, setQuickTitle] = useState("");
  const [editingList, setEditingList] = useState<EditingList>(null);
  const today = useToday();
  const sheet = useSheet();

  const setFilter = (patch: Partial<TaskFilter>) => {
    lastFilter = { ...filter, ...patch };
    setFilterState(lastFilter);
  };
  const setView = (v: View) => setViewState((lastView = v));
  const setGrouping = (g: Grouping) => setGroupingState((lastGrouping = g));
  const setSorting = (s: Sorting) => setSortingState((lastSorting = s));

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const tagMap = useMemo(() => new Map(tags.map((g) => [g.id, g])), [tags]);

  // A filter pointing at a deleted project or tag falls back to "all".
  const scope: Scope = filter.scope.kind === "project" && !projectMap.has(filter.scope.id) ? { kind: "all" } : filter.scope;
  const tagId = filter.tagId && tagMap.has(filter.tagId) ? filter.tagId : null;

  const openStatuses = statuses.filter((s) => !isDoneStatus(s));
  // Completed tasks are all in one column, so the column filter is only for open ones.
  const statusId = filter.status !== "completed" && openStatuses.some((s) => s.id === filter.statusId) ? filter.statusId : null;

  // The board shows every column, so there only the other filters apply.
  const filtered = useMemo(() => {
    const byView: Partial<TaskFilter> = view === "board" ? { status: "all", statusId: null } : { statusId };
    return filterTasks(tasks, { ...filter, scope, tagId, ...byView }, today, statuses);
    // scope is derived from filter and projectMap, both listed.
  }, [tasks, filter, projectMap, tagId, today, view, statusId, statuses]);

  const groups = useMemo(() => {
    if (view === "board") return [];
    return groupTasks(sortTasks(filtered, sorting, settings.language), grouping, today, projects.map((p) => p.id));
  }, [view, filtered, sorting, grouping, today, settings.language, projects]);

  const activeCount = (match: (task: Task) => boolean) => tasks.filter((task) => task.completedAt === null && match(task)).length;

  /** A new task gets the properties the list is filtered by. */
  const newTask = (statusId?: string) =>
    editors.newTask({
      projectId: scope.kind === "project" ? scope.id : null,
      tagIds: tagId ? [tagId] : [],
      dueDate: filter.due === "today" ? today : undefined,
      statusId,
    });

  const quickAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (quickTitle.trim() === "") return;
    await tasksRepository.create(
      {
        title: quickTitle,
        description: "",
        projectId: scope.kind === "project" ? scope.id : null,
        priority: filter.priority ?? 0,
        dueDate: filter.due === "today" ? today : null,
        dueAt: null,
        rrule: null,
        timeZone: systemTimeZone(),
      },
      tagId ? [tagId] : [],
    );
    setQuickTitle("");
  };

  const groupTitle = (id: string): ReactNode => {
    const [kind, value] = id.split(":");
    if (kind === "due") return t(`tasks.groups.${value}`);
    if (kind === "priority") return t(`tasks.priorities.${value}`);
    if (kind === "project") {
      const project = value ? projectMap.get(value) : undefined;
      return project ? (
        <span className="inline-flex items-center gap-2">
          <ColorDot color={project.color} />
          {project.name}
        </span>
      ) : (
        t("tasks.inbox")
      );
    }
    return null;
  };

  const scopeTitle = scope.kind === "project" ? projectMap.get(scope.id)?.name : scope.kind === "inbox" ? t("tasks.inbox") : t("tasks.allTasks");
  const listRepo: Record<"project" | "tag", ColorListRepository> = { project: projectsRepository, tag: tagsRepository };

  const actions = (
    <div className={`flex flex-wrap items-center gap-4 ${sheet ? "justify-between" : ""}`}>
      <SegmentedControl size="sm" label={t("tasks.view")} value={view} onChange={setView} options={VIEWS.map((v) => ({ value: v, label: t(`tasks.views.${v}`) }))} />
      <Button size="sm" variant="primary" icon={Plus} onClick={() => newTask()}>
        {t("tasks.newTask")}
      </Button>
    </div>
  );
  const lists = (
    <nav aria-label={t("tasks.lists")} className="grid gap-5">
      <div className="grid gap-1">
        <ScopeButton icon={Layers} label={t("tasks.allTasks")} count={activeCount(() => true)} selected={scope.kind === "all"} onClick={() => setFilter({ scope: { kind: "all" } })} />
        <ScopeButton icon={Inbox} label={t("tasks.inbox")} count={activeCount((task) => task.projectId === null)} selected={scope.kind === "inbox"} onClick={() => setFilter({ scope: { kind: "inbox" } })} />
      </div>
      <ListSection title={t("tasks.projects")} addLabel={t("tasks.newProject")} onAdd={() => setEditingList({ kind: "project" })}>
        {projects.map((p) => (
          <ScopeButton
            key={p.id}
            color={p.color}
            label={p.name}
            count={activeCount((task) => task.projectId === p.id)}
            selected={scope.kind === "project" && scope.id === p.id}
            onClick={() => setFilter({ scope: { kind: "project", id: p.id } })}
            onEdit={() => setEditingList({ kind: "project", item: p })}
            editLabel={t("tasks.editNamed", { name: p.name })}
          />
        ))}
      </ListSection>
      <ListSection title={t("tasks.tags")} addLabel={t("tasks.newTag")} onAdd={() => setEditingList({ kind: "tag" })}>
        {tags.map((g) => (
          <ScopeButton
            key={g.id}
            color={g.color}
            label={g.name}
            count={activeCount((task) => task.tagIds.includes(g.id))}
            selected={tagId === g.id}
            onClick={() => setFilter({ tagId: tagId === g.id ? null : g.id })}
            onEdit={() => setEditingList({ kind: "tag", item: g })}
            editLabel={t("tasks.editNamed", { name: g.name })}
          />
        ))}
      </ListSection>
    </nav>
  );
  const content = (
    <section aria-label={scopeTitle} className={`grid grid-cols-1 gap-4 ${sheet ? "" : "ui-card p-5"}`}>
      <form onSubmit={quickAdd} className="flex gap-2">
        <TextInput
          name="quick-task"
          aria-label={t("tasks.quickAdd")}
          placeholder={t("tasks.quickAddPlaceholder")}
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
        />
        <Button type="submit" icon={Plus} disabled={quickTitle.trim() === ""}>
          {t("common.add")}
        </Button>
      </form>

      {view === "list" && <SegmentedControl label={t("tasks.status")} value={filter.status} onChange={(status) => setFilter({ status })} options={STATUSES.map((s) => ({ value: s, label: t(`tasks.statuses.${s}`) }))} />}
      <div className={`grid grid-cols-2 gap-3 ${view === "list" ? (sheet ? "min-[900px]:grid-cols-5" : "xl:grid-cols-5") : ""}`}>
        {view === "list" && (
          <LabeledSelect
            label={t("board.column")}
            value={statusId ?? ""}
            disabled={filter.status === "completed"}
            onChange={(id) => setFilter({ statusId: id || null })}
            options={[["", t("board.anyColumn")], ...openStatuses.map((s): [string, string] => [s.id, statusName(s)])]}
          />
        )}
        <LabeledSelect label={t("tasks.due")} value={filter.due} onChange={(due) => setFilter({ due: due as DueFilter })} options={DUE_FILTERS.map((d) => [d, t(`tasks.dueFilters.${d}`)])} />
        <LabeledSelect
          label={t("tasks.priority")}
          value={filter.priority === null ? "" : String(filter.priority)}
          onChange={(p) => setFilter({ priority: p === "" ? null : (Number(p) as Priority) })}
          options={[["", t("tasks.anyPriority")], ...([3, 2, 1, 0] as const).map((p): [string, string] => [String(p), t(`tasks.priorities.${p}`)])]}
        />
        {view === "list" && <LabeledSelect label={t("tasks.groupBy")} value={grouping} onChange={(g) => setGrouping(g as Grouping)} options={GROUPINGS.map((g) => [g, t(`tasks.groupings.${g}`)])} />}
        {view === "list" && <LabeledSelect label={t("tasks.sortBy")} value={sorting} onChange={(s) => setSorting(s as Sorting)} options={SORTINGS.map((s) => [s, t(`tasks.sortings.${s}`)])} />}
      </div>

      {view === "board" ? (
        <TaskBoard tasks={filtered} statuses={statuses} projects={projectMap} tags={tagMap} today={today} hideProject={scope.kind === "project"} onOpen={editors.openTask} onAdd={newTask} />
      ) : groups.length === 0 ? (
        <EmptyState text={tasks.length === 0 ? t("tasks.emptyAll") : t("tasks.emptyFiltered")} />
      ) : (
        <div className="grid gap-4">
          {groups.map((group) => (
            <section key={group.id}>
              {group.id !== "all" && (
                <h2 className={sheet ? `ui-sheet-rule ui-figure flex items-baseline gap-2 pt-2 pb-1.5 text-[21px] ${group.id === "due:overdue" ? "text-danger" : ""}` : "mb-1 flex items-center gap-2 px-3 text-sm font-bold text-ink-muted"}>
                  {groupTitle(group.id)}
                  <span className="tabular-nums">{group.tasks.length}</span>
                </h2>
              )}
              <ul className="grid grid-cols-1">
                {group.tasks.map((task) => (
                  <TaskRow key={task.id} task={task} today={today} projects={projectMap} tags={tagMap} onOpen={editors.openTask} hideProject={scope.kind === "project" || grouping === "project"} plain={sheet} showDate />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <>
      {sheet ? (
        <div className="flex h-full">
          <aside className="ui-leaf w-60 shrink-0 overflow-y-auto px-7 py-5.5 max-[1180px]:w-52 max-[1180px]:px-4">
            <h1 className="ui-page-title mb-5">{t("nav.tasks")}</h1>
            {lists}
          </aside>
          <div className="min-w-0 flex-1 overflow-y-auto px-7 pt-5 pb-8">
            <div className="mb-4">{actions}</div>
            {content}
          </div>
        </div>
      ) : (
        <>
          <PageHeader title={t("nav.tasks")} actions={actions} />
          <div className="grid items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
            {lists}
            {content}
          </div>
        </>
      )}

      {editingList && (
        <ColorItemDialog
          title={
            editingList.item
              ? t("tasks.editNamed", { name: editingList.item.name })
              : t(editingList.kind === "project" ? "tasks.newProject" : "tasks.newTag")
          }
          item={editingList.item}
          usedColors={(editingList.kind === "project" ? projects : tags).map((i) => i.color)}
          onClose={() => setEditingList(null)}
          onSave={async (input) => {
            const repo = listRepo[editingList.kind];
            if (editingList.item) await repo.update(editingList.item.id, input);
            else await repo.create(input);
          }}
          onDelete={
            editingList.item
              ? async () => {
                  const repo = listRepo[editingList.kind];
                  const id = editingList.item!.id;
                  await repo.remove(id);
                  toast.deleted(t(editingList.kind === "project" ? "tasks.projectDeleted" : "tasks.tagDeleted"), () => repo.restore(id));
                }
              : undefined
          }
        />
      )}
    </>
  );
}

interface ScopeButtonProps {
  label: string;
  count: number;
  selected: boolean;
  onClick: () => void;
  icon?: typeof Inbox;
  color?: string;
  onEdit?: () => void;
  editLabel?: string;
}

function ScopeButton({ label, count, selected, onClick, icon: Icon, color, onEdit, editLabel }: ScopeButtonProps) {
  return (
    <div className="group flex items-center">
      <button
        type="button"
        aria-pressed={selected}
        onClick={onClick}
        className={`ui-scope ui-button-ghost flex min-w-0 flex-1 items-center gap-2.5 px-3 py-1.5 text-left text-sm ${selected ? "bg-surface-alt text-ink" : ""}`}
      >
        {Icon && <Icon size={16} strokeWidth={2.4} aria-hidden="true" />}
        {color && <ColorDot color={color} />}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {count > 0 && <span className="text-xs tabular-nums text-ink-muted">{count}</span>}
      </button>
      {onEdit && editLabel && (
        <IconButton
          icon={Pencil}
          size={14}
          label={editLabel}
          onClick={onEdit}
          className="opacity-0 transition-[opacity,background-color,color] duration-150 ease-out group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
        />
      )}
    </div>
  );
}

function ListSection({ title, addLabel, onAdd, children }: { title: string; addLabel: string; onAdd: () => void; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <div className="ui-scope-head flex items-center justify-between px-3">
        <h2 className="ui-subheading text-sm font-bold text-ink-muted">{title}</h2>
        <IconButton icon={Plus} size={16} label={addLabel} onClick={onAdd} />
      </div>
      {children}
    </div>
  );
}

function LabeledSelect({ label, value, disabled, onChange, options }: { label: string; value: string; disabled?: boolean; onChange: (v: string) => void; options: [string, string][] }) {
  const id = useId();
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-xs font-medium text-ink-muted">
        {label}
      </label>
      <Select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className="w-full text-sm">
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </Select>
    </div>
  );
}
