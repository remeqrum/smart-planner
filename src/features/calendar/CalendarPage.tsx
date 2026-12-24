import { useEffect, useMemo, useState } from "react";
import FullCalendar, { useCalendarController, type DateSelectInfo, type EventChangeInfo } from "@fullcalendar/react";
import classicTheme from "@fullcalendar/react/themes/classic";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import multiMonthPlugin from "@fullcalendar/react/multimonth";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import interactionPlugin from "@fullcalendar/react/interaction";
import ruLocale from "@fullcalendar/react/locales/ru";
import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/classic/theme.css";
import { ChevronLeft, ChevronRight, Plus, Tag } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../app/editors";
import { Button, IconButton } from "../../components/ui/Button";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { dayLabelsRepository, type DayLabel } from "../../data/dayLabelsRepository";
import { parseOccurrenceKey } from "../../data/eventSeries";
import { eventsRepository, type EditScope, type EventEdit, type EventOccurrence, type EventRange } from "../../data/eventsRepository";
import { useEventCategories, useQuery } from "../../data/useQuery";
import { addDays, dateOf, instantOf, minutesBetween, addMinutesToInstant, systemTimeZone, todayDate } from "../../lib/time";
import { useSettings } from "../../settings/SettingsProvider";
import { labelIdOf, movedEvent, rangeOf, toCalendarItem, toLabelItem } from "./calendarMapping";
import { DayLabelDialog } from "./DayLabelDialog";
import { ScopeDialog } from "./ScopeDialog";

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
  const controller = useCalendarController();
  const timeZone = systemTimeZone();
  const categories = useEventCategories();
  const [range, setRange] = useState<EventRange | null>(null);
  const [view, setView] = useState<ViewId>(lastView);

  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);
  const [labelDialog, setLabelDialog] = useState<{ label?: DayLabel; date: string } | null>(null);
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

  const items = useMemo(() => {
    const byId = new Map(categories.map((c) => [c.id, c]));
    return [...labels.map(toLabelItem), ...events.map((e) => toCalendarItem(e, byId))];
  }, [events, labels, categories]);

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
    const { id, occurrenceDate } = parseOccurrenceKey(info.event.id);
    const original = await eventsRepository.get(id, occurrenceDate);
    if (!original) return info.revert();
    const { id: _id, occurrenceDate: _date, ...input } = original;
    const moved = movedEvent(input, info.event, timeZone);
    if (!occurrenceDate) return eventsRepository.update(id, moved);
    const { rrule: _rule, ...edit } = moved;
    setPendingMove({ id, occurrenceDate, edit, revert: info.revert });
  };

  const applyMove = async (scope: EditScope) => {
    if (!pendingMove) return;
    setPendingMove(null);
    await eventsRepository.updateOccurrence(pendingMove.id, pendingMove.occurrenceDate, pendingMove.edit, scope);
  };

  const openItem = (itemId: string) => {
    const labelId = labelIdOf(itemId);
    if (labelId) {
      const label = labels.find((l) => l.id === labelId);
      if (label) setLabelDialog({ label, date: label.startDate });
      return;
    }
    const { id, occurrenceDate } = parseOccurrenceKey(itemId);
    editors.openEvent(id, occurrenceDate);
  };

  // A new label starts on today when it is on screen, otherwise on the first day shown.
  const newLabelDate = () => {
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
      <header className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button size="sm" onClick={() => controller.today()} aria-keyshortcuts="T">
            {t("calendar.today")}
          </Button>
          <IconButton icon={ChevronLeft} label={t("calendar.previous")} onClick={() => controller.prev()} aria-keyshortcuts="ArrowLeft" />
          <IconButton icon={ChevronRight} label={t("calendar.next")} onClick={() => controller.next()} aria-keyshortcuts="ArrowRight" />
        </div>
        <h1 className="ui-page-title min-w-48 flex-1 first-letter:uppercase" aria-live="polite">
          {controller.view?.title ?? ""}
        </h1>
        <SegmentedControl
          size="sm"
          label={t("calendar.view")}
          value={view}
          onChange={changeView}
          options={VIEWS.map((v) => ({ value: v.id, label: t(`calendar.views.${v.key}`) }))}
        />
        <Button icon={Tag} title={t("dayLabels.add")} className="text-sm" onClick={() => setLabelDialog({ date: newLabelDate() })}>
          {t("dayLabels.button")}
        </Button>
        <Button variant="primary" icon={Plus} title={t("calendar.newEvent")} className="text-sm" onClick={() => editors.newEvent()}>
          {t("calendar.event")}
        </Button>
      </header>
      <div className="ui-card min-h-0 flex-1 overflow-hidden p-0">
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
          views={YEAR_OPTIONS}
          backgroundEventContent={(info) =>
            // No room for names in the year view: the color is enough there.
            info.view.type === "multiMonthYear" ? null : (
              <span data-label-item={info.event.id} className="pointer-events-auto block max-w-full cursor-pointer truncate px-1.5 py-0.5 text-xs font-bold text-ink hover:underline">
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
          eventClick={(info) => openItem(info.event.id)}
          eventDrop={onChange}
          eventResize={onChange}
        />
      </div>
      {labelDialog && <DayLabelDialog
          key={labelDialog.label?.id ?? "new"}
          label={labelDialog.label}
          date={labelDialog.date}
          visible={labels}
          onEdit={(label) => setLabelDialog({ label, date: label.startDate })}
          onClose={() => setLabelDialog(null)} />}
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
