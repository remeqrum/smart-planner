import { useEffect, useMemo, useState } from "react";
import FullCalendar, { useCalendarController, type DateSelectInfo, type EventChangeInfo } from "@fullcalendar/react";
import classicTheme from "@fullcalendar/react/themes/classic";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import interactionPlugin from "@fullcalendar/react/interaction";
import ruLocale from "@fullcalendar/react/locales/ru";
import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/classic/theme.css";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../app/editors";
import { Button, IconButton } from "../../components/ui/Button";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { eventsRepository, type EventRange } from "../../data/eventsRepository";
import { useEventCategories, useQuery } from "../../data/useQuery";
import { addDays, dateOf, instantOf, minutesBetween, addMinutesToInstant, systemTimeZone } from "../../lib/time";
import { useSettings } from "../../settings/SettingsProvider";
import { movedEvent, rangeOf, toCalendarItem } from "./calendarMapping";

const VIEWS = [
  { id: "timeGridDay", key: "day", shortcut: "KeyD" },
  { id: "timeGridWeek", key: "week", shortcut: "KeyW" },
  { id: "dayGridMonth", key: "month", shortcut: "KeyM" },
] as const;
type ViewId = (typeof VIEWS)[number]["id"];

const PLUGINS = [classicTheme, dayGridPlugin, timeGridPlugin, interactionPlugin];

// Remembered while the app runs, so switching sections keeps the place in the calendar.
let lastView: ViewId = "timeGridWeek";
let lastDate: Date | undefined;

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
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

  const events = useQuery(
    () => (range ? eventsRepository.listInRange(range) : Promise.resolve([])),
    [],
    ["events"],
    range ? `${range.startInstant}/${range.endInstant}` : "",
  );

  const items = useMemo(() => {
    const byId = new Map(categories.map((c) => [c.id, c]));
    return events.map((e) => toCalendarItem(e, byId));
  }, [events, categories]);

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

  // D, W, M switch views, T goes to today, arrows move back and forward (any keyboard layout).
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
    const original = await eventsRepository.get(info.event.id);
    if (!original) return info.revert();
    const { id, ...input } = original;
    await eventsRepository.update(id, movedEvent(input, info.event, timeZone));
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
          label={t("calendar.view")}
          value={view}
          onChange={changeView}
          options={VIEWS.map((v) => ({ value: v.id, label: t(`calendar.views.${v.key}`) }))}
        />
        <Button variant="primary" icon={Plus} onClick={() => editors.newEvent()}>
          {t("calendar.newEvent")}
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
          scrollTime="07:00:00"
          slotHeaderFormat={timeFormat}
          eventTimeFormat={timeFormat}
          events={items}
          datesSet={(info) => {
            lastDate = info.view.currentStart;
            setRange(rangeOf(info.start, info.end, timeZone));
          }}
          select={onSelect}
          eventClick={(info) => editors.openEvent(info.event.id)}
          eventDrop={onChange}
          eventResize={onChange}
        />
      </div>
    </div>
  );
}
