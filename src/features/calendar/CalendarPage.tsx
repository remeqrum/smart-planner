import { useEffect, useMemo, useState } from "react";
import FullCalendar, { useCalendarController, type DateSelectInfo, type EventChangeInfo, type EventReceiveInfo } from "@fullcalendar/react";
import classicTheme from "@fullcalendar/react/themes/classic";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import multiMonthPlugin from "@fullcalendar/react/multimonth";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import interactionPlugin from "@fullcalendar/react/interaction";
import ruLocale from "@fullcalendar/react/locales/ru";
import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/classic/theme.css";
import { ChevronLeft, ChevronRight, ListChecks, Plus, Tag } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../app/editors";
import { Button, IconButton } from "../../components/ui/Button";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { dayLabelsRepository, type DayLabel } from "../../data/dayLabelsRepository";
import { parseOccurrenceKey } from "../../data/eventSeries";
import { eventsRepository, type EditScope, type EventEdit, type EventOccurrence, type EventRange } from "../../data/eventsRepository";
import { tasksRepository, type Task } from "../../data/tasksRepository";
import { timeBlocksRepository, type TaskBlock } from "../../data/timeBlocksRepository";
import { useEventCategories, usePlannedWorkouts, useProjects, useQuery } from "../../data/useQuery";
import { addDays, dateOf, instantOf, minutesBetween, addMinutesToInstant, systemTimeZone, todayDate } from "../../lib/time";
import { useToday } from "../../lib/useToday";
import { useSettings } from "../../settings/SettingsProvider";
import { useSheet } from "../../theme/useSheet";
import { DEFAULT_BLOCK_MINUTES } from "../tasks/blockForm";
import { BlockDialog, type BlockTarget } from "./BlockDialog";
import { BlockContent, DueContent, EventContent, WorkoutContent } from "./CalendarItemContent";
import { itemRef, movedEvent, rangeOf, toBlockItem, toCalendarItem, toDueItem, toLabelItem, toWorkoutItem, type CalendarItem } from "./calendarMapping";
import { SHEET_OPTIONS } from "./calendarSheet";
import { DayLabelDialog } from "./DayLabelDialog";
import { ScopeDialog } from "./ScopeDialog";
import { TaskPanel } from "./TaskPanel";

const VIEWS = [
  { id: "timeGridDay", key: "day", shortcut: "KeyD" },
  { id: "timeGridWeek", key: "week", shortcut: "KeyW" },
  { id: "dayGridMonth", key: "month", shortcut: "KeyM" },
  { id: "multiMonthYear", key: "year", shortcut: "KeyY" },
] as const;
type ViewId = (typeof VIEWS)[number]["id"];

const PLUGINS = [classicTheme, dayGridPlugin, timeGridPlugin, multiMonthPlugin, interactionPlugin];

// Year cells are too small for times.
const YEAR_OPTIONS = { multiMonthYear: { displayEventTime: false } };

// Remembered while the app runs, so switching sections keeps the place in the calendar.
let lastView: ViewId = "timeGridWeek";
let lastDate: Date | undefined;

const NO_EVENTS: EventOccurrence[] = [];
const NO_LABELS: DayLabel[] = [];
const NO_BLOCKS: TaskBlock[] = [];
const NO_TASKS: Task[] = [];

const PANEL_KEY = "smart-planner.task-panel";

/** A dragged occurrence of a recurring event, waiting for the user to say what the move applies to. */
interface PendingMove {
  id: string;
  occurrenceDate: string;
  edit: EventEdit;
  revert: () => void;
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

const DAY_MS = 25 * 60 * 60 * 1000; // up to 25 hours when clocks change

/** The calendar writes "Декабрь 2026 г.", the rest of the app does not. */
const yearOnly = (title: string) => title.replace(/\s?г\.$/, "");

/** Labels are background events under the day cells, which FullCalendar does not make clickable. */
function labelItemAt(e: MouseEvent): string | undefined {
  return document
    .elementsFromPoint(e.clientX, e.clientY)
    .find((el): el is HTMLElement => el instanceof HTMLElement && el.dataset.labelItem !== undefined)?.dataset.labelItem;
}

export function CalendarPage() {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const editors = useEditors();
  const sheet = useSheet();
  const controller = useCalendarController();
  const timeZone = systemTimeZone();
  const categories = useEventCategories();
  const [range, setRange] = useState<EventRange | null>(null);
  const [view, setView] = useState<ViewId>(lastView);

  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);
  const [labelDialog, setLabelDialog] = useState<{ label?: DayLabel; date: string } | null>(null);
  const [blockDialog, setBlockDialog] = useState<BlockTarget | null>(null);
  const [panelOpen, setPanelOpen] = useState(() => localStorage.getItem(PANEL_KEY) !== "closed");
  const rangeKey = range ? `${range.startInstant}/${range.endInstant}` : "";

  const events = useQuery(
    () => (range ? eventsRepository.listInRange(range) : Promise.resolve(NO_EVENTS)),
    NO_EVENTS,
    ["events"],
    rangeKey,
  );
  const labels = useQuery(
    () => (range ? dayLabelsRepository.listInRange(range.startDate, range.endDate) : Promise.resolve(NO_LABELS)),
    NO_LABELS,
    ["dayLabels"],
    rangeKey,
  );

  const blocks = useQuery(
    () => (range ? timeBlocksRepository.listInRange(range.startInstant, range.endInstant) : Promise.resolve(NO_BLOCKS)),
    NO_BLOCKS,
    ["timeBlocks", "tasks"],
    rangeKey,
  );
  const tasks = useQuery(() => tasksRepository.list(), NO_TASKS, ["tasks", "projects"]);
  const projects = useProjects();
  const workouts = usePlannedWorkouts();
  const today = useToday();

  const items = useMemo(() => {
    const categoryMap = new Map(categories.map((c) => [c.id, c]));
    const projectMap = new Map(projects.map((p) => [p.id, p]));
    const workoutMap = new Map(workouts.map((w) => [w.eventId, w]));
    const isDue = (task: Task): task is Task & { dueDate: string } =>
      range !== null && task.dueDate !== null && range.startDate <= task.dueDate && task.dueDate <= range.endDate;
    return [
      ...labels.map(toLabelItem),
      ...events.map((e) => {
        const workout = workoutMap.get(e.id);
        return workout ? toWorkoutItem(e, workout, today) : toCalendarItem(e, categoryMap);
      }),
      ...tasks.filter(isDue).map((task) => toDueItem(task, projectMap)),
      // A year of blocks would hide everything else.
      ...(view === "multiMonthYear" ? [] : blocks.map((b) => toBlockItem(b, projectMap))),
    ];
  }, [events, labels, categories, tasks, blocks, projects, workouts, today, range, view]);

  const canPlan = view === "timeGridDay" || view === "timeGridWeek";
  const togglePanel = () => {
    localStorage.setItem(PANEL_KEY, panelOpen ? "closed" : "open");
    setPanelOpen(!panelOpen);
  };

  const changeView = (id: ViewId) => {
    // If today is on screen, keep it on screen in the new view (like most calendars do).
    const current = controller.view;
    const now = new Date();
    const showsToday = current !== undefined && current.activeStart <= now && now < current.activeEnd;
    lastView = id;
    setView(id);
    controller.changeView(id);
    if (showsToday) controller.gotoDate(now);
  };

  // D, W, M, Y switch views, T goes to today, arrows move back and forward (any keyboard layout).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || isTyping(e.target) || document.querySelector("dialog[open]")) return;
      const match = VIEWS.find((v) => v.shortcut === e.code);
      if (match) changeView(match.id);
      else if (e.code === "KeyT") controller.today();
      else if (e.key === "ArrowLeft") controller.prev();
      else if (e.key === "ArrowRight") controller.next();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const onSelect = (info: DateSelectInfo) => {
    info.view.calendar.unselect();
    const labelItem = info.jsEvent && labelItemAt(info.jsEvent);
    if (labelItem && info.end.getTime() - info.start.getTime() <= DAY_MS) return openItem(labelItem);
    if (info.allDay) {
      editors.newEvent({ allDay: true, start: dateOf(info.start, timeZone), end: addDays(dateOf(info.end, timeZone), -1) });
      return;
    }
    const start = instantOf(info.start);
    let end = instantOf(info.end);
    // A single click selects one slot: make that a one hour event.
    if (minutesBetween(start, end) <= 30) end = addMinutesToInstant(start, 60);
    editors.newEvent({ start, end });
  };

  const onChange = async (info: EventChangeInfo) => {
    const ref = itemRef(info.event.id);
    if (ref.kind === "block") {
      const { start, end } = info.event;
      if (!start) return info.revert();
      const from = instantOf(start);
      return timeBlocksRepository.move(ref.id, { start: from, end: end ? instantOf(end) : addMinutesToInstant(from, DEFAULT_BLOCK_MINUTES), timeZone });
    }
    const { id, occurrenceDate } = parseOccurrenceKey(info.event.id);
    const original = await eventsRepository.get(id, occurrenceDate);
    if (!original) return info.revert();
    const { id: _id, occurrenceDate: _date, ...input } = original;
    const moved = movedEvent(input, info.event, timeZone);
    if (!occurrenceDate) return eventsRepository.update(id, moved);
    const { rrule: _rule, ...edit } = moved;
    setPendingMove({ id, occurrenceDate, edit, revert: info.revert });
  };

  /** A task was dropped from the side panel. FullCalendar's own copy of it is replaced by a saved block. */
  const onReceive = async (info: EventReceiveInfo) => {
    const { start, extendedProps } = info.event;
    const taskId = extendedProps.taskId as string | undefined;
    info.revert();
    if (!start || !taskId) return;
    const from = instantOf(start);
    await timeBlocksRepository.create({ taskId, start: from, end: addMinutesToInstant(from, DEFAULT_BLOCK_MINUTES), timeZone });
  };

  const applyMove = async (scope: EditScope) => {
    if (!pendingMove) return;
    setPendingMove(null);
    await eventsRepository.updateOccurrence(pendingMove.id, pendingMove.occurrenceDate, pendingMove.edit, scope);
  };

  const openItem = (itemId: string) => {
    const ref = itemRef(itemId);
    if (ref.kind === "label") {
      const label = labels.find((l) => l.id === ref.id);
      if (label) setLabelDialog({ label, date: label.startDate });
      return;
    }
    if (ref.kind === "block") {
      const block = blocks.find((b) => b.id === ref.id);
      if (block) setBlockDialog({ block });
      return;
    }
    if (ref.kind === "due") return editors.openTask(ref.id);
    const { id, occurrenceDate } = parseOccurrenceKey(itemId);
    editors.openEvent(id, occurrenceDate);
  };

  // A new label or block starts on today when it is on screen, otherwise on the first day shown.
  const firstUsefulDate = () => {
    const today = todayDate(timeZone);
    const current = controller.view;
    if (!current) return today;
    const first = dateOf(current.currentStart, timeZone);
    return first <= today && today < dateOf(current.currentEnd, timeZone) ? today : first;
  };

  const hour12 = settings.timeFormat === "12h";
  const timeFormat = { hour: "2-digit", minute: "2-digit", hour12 } as const;

  return (
    <div className="flex h-full min-h-[560px] flex-col">
      <header className="mb-4 flex min-h-10 flex-wrap items-center gap-3">
        <div className={`flex items-center gap-1 ${sheet ? "order-1 flex-1" : ""}`}>
          <Button size="sm" onClick={() => controller.today()} aria-keyshortcuts="T">
            {t("calendar.today")}
          </Button>
          <IconButton icon={ChevronLeft} label={t("calendar.previous")} onClick={() => controller.prev()} aria-keyshortcuts="ArrowLeft" />
          <IconButton icon={ChevronRight} label={t("calendar.next")} onClick={() => controller.next()} aria-keyshortcuts="ArrowRight" />
        </div>
        <h1 className={`ui-page-title first-letter:uppercase ${sheet ? "min-w-68" : "min-w-48 flex-1"}`} aria-live="polite">
          {yearOnly(controller.view?.title ?? "")}
        </h1>
        <div className={sheet ? "ui-calendar-actions order-2 flex flex-wrap items-center gap-2" : "contents"}>
          <SegmentedControl
            size="sm"
            label={t("calendar.view")}
            value={view}
            onChange={changeView}
            options={VIEWS.map((v) => ({ value: v.id, label: t(`calendar.views.${v.key}`) }))}
          />
          {canPlan && (
            <Button
              size="sm"
              icon={ListChecks}
              aria-pressed={panelOpen}
              title={t("calendar.taskPanel")}
              className={panelOpen ? "bg-surface-alt!" : ""}
              onClick={togglePanel}
            >
              <span className="max-2xl:sr-only">{t("nav.tasks")}</span>
            </Button>
          )}
          <Button size="sm" icon={Tag} title={t("dayLabels.add")} onClick={() => setLabelDialog({ date: firstUsefulDate() })}>
            <span className="max-2xl:sr-only">{t("dayLabels.button")}</span>
          </Button>
          <Button size="sm" variant="primary" icon={Plus} title={t("calendar.newEvent")} onClick={() => editors.newEvent()}>
            {t("calendar.event")}
          </Button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 gap-4">
        <div className="ui-card ui-calendar min-w-0 flex-1 overflow-hidden p-0">
          <FullCalendar
            controller={controller}
            plugins={PLUGINS}
            initialView={lastView}
            initialDate={lastDate}
            headerToolbar={false}
            locale={settings.language === "ru" ? ruLocale : "en"}
            firstDay={settings.weekStart}
            height="100%"
            borderless
            nowIndicator
            selectable
            selectMirror
            editable
            dayMaxEvents
            navLinks
            navLinkDayClick={(date) => {
              changeView("timeGridDay");
              controller.gotoDate(date);
            }}
            multiMonthMaxColumns={3}
            singleMonthMinWidth={260}
            {...(sheet ? SHEET_OPTIONS : undefined)}
            // The all-day row has no line of its own for the name of a day label.
            dayCellTopClass={canPlan && labels.length > 0 ? "h-5" : ""}
            singleMonthHeaderClass="ui-year-month"
            views={YEAR_OPTIONS}
            // Filled events stand out more than what is done. The year has no room for that.
            eventDisplay={view === "dayGridMonth" ? "block" : "auto"}
            backgroundEventContent={(info) =>
              // No room for names in the year view: the color is enough there.
              info.view.type === "multiMonthYear" ? null : (
                <span data-label-item={info.event.id} className="pointer-events-auto block max-w-full cursor-pointer truncate px-1.5 py-0.5 text-xs font-semibold text-ink hover:underline">
                  {info.event.title}
                </span>
              )
            }
            scrollTime="07:00:00"
            slotHeaderFormat={timeFormat}
            eventTimeFormat={timeFormat}
            events={items}
            datesSet={(info) => {
              lastDate = info.view.currentStart;
              setRange(rangeOf(info.start, info.end, timeZone));
            }}
            select={onSelect}
            eventClick={(info) => {
              // The checkbox of a time block works on its own.
              if (!(info.jsEvent.target instanceof HTMLInputElement)) openItem(info.event.id);
            }}
            eventDrop={onChange}
            eventResize={onChange}
            eventReceive={onReceive}
            // Time blocks need a time of day and are shorter than a day. A workout belongs to one day.
            eventAllow={(span, event) => {
              if (event?.extendedProps.workout) return span.end.getTime() - span.start.getTime() <= DAY_MS;
              const isBlock = event?.extendedProps.taskId || event?.extendedProps.block;
              return !isBlock || (!span.allDay && minutesBetween(instantOf(span.start), instantOf(span.end)) < 24 * 60);
            }}
            eventContent={(info) => {
              const { block, dueTask, workout } = info.event.extendedProps as NonNullable<CalendarItem["extendedProps"]>;
              if (block) return <BlockContent block={block} timeText={info.timeText} short={info.isShort || !canPlan} />;
              if (dueTask) return <DueContent title={info.event.title} done={dueTask.done} />;
              if (workout) return <WorkoutContent title={info.event.title} status={workout.status} timeText={canPlan ? info.timeText : ""} short={info.isShort || !canPlan} />;
              if (view === "multiMonthYear") return true;
              return <EventContent title={info.event.title} timeText={info.timeText} short={info.isShort || !canPlan} />;
            }}
          />
        </div>
        {canPlan && panelOpen && <TaskPanel tasks={tasks} projects={projects} onSchedule={(task) => setBlockDialog({ task, date: firstUsefulDate() })} />}
      </div>
      {blockDialog && <BlockDialog target={blockDialog} onClose={() => setBlockDialog(null)} />}
      {labelDialog && (
        <DayLabelDialog
          key={labelDialog.label?.id ?? "new"}
          label={labelDialog.label}
          date={labelDialog.date}
          visible={labels}
          onEdit={(label) => setLabelDialog({ label, date: label.startDate })}
          onClose={() => setLabelDialog(null)}
        />
      )}
      {pendingMove && (
        <ScopeDialog
          action="edit"
          onSelect={applyMove}
          onClose={() => {
            pendingMove.revert();
            setPendingMove(null);
          }}
        />
      )}
    </div>
  );
}
