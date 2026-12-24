import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { EventDialog } from "../features/calendar/EventDialog";
import type { EventDraft } from "../features/calendar/eventForm";
import { TaskDialog } from "../features/tasks/TaskDialog";
import type { TaskDraft } from "../features/tasks/taskForm";

/** Opens the event and task editors from any screen (calendar, tasks, today, search). */
interface EditorsApi {
  newEvent(draft?: EventDraft): void;
  /** For a recurring event, `occurrenceDate` says which occurrence. */
  openEvent(id: string, occurrenceDate?: string | null): void;
  newTask(draft?: TaskDraft): void;
  openTask(id: string): void;
}

type Editing =
  | { kind: "event"; id?: string; occurrenceDate?: string | null; draft?: EventDraft }
  | { kind: "task"; id?: string; draft?: TaskDraft }
  | null;

const EditorsContext = createContext<EditorsApi | null>(null);

export function EditorsProvider({ children }: { children: ReactNode }) {
  const [editing, setEditing] = useState<Editing>(null);
  const close = useCallback(() => setEditing(null), []);

  const api = useMemo<EditorsApi>(
    () => ({
      newEvent: (draft) => setEditing({ kind: "event", draft }),
      openEvent: (id, occurrenceDate) => setEditing({ kind: "event", id, occurrenceDate }),
      newTask: (draft) => setEditing({ kind: "task", draft }),
      openTask: (id) => setEditing({ kind: "task", id }),
    }),
    [],
  );

  return (
    <EditorsContext.Provider value={api}>
      {children}
      {editing?.kind === "event" && <EventDialog key={editing.id ?? "new"} eventId={editing.id} occurrenceDate={editing.occurrenceDate} draft={editing.draft} onClose={close} />}
      {editing?.kind === "task" && <TaskDialog key={editing.id ?? "new"} taskId={editing.id} draft={editing.draft} onClose={close} />}
    </EditorsContext.Provider>
  );
}

export function useEditors(): EditorsApi {
  const ctx = useContext(EditorsContext);
  if (!ctx) throw new Error("useEditors must be used inside EditorsProvider");
  return ctx;
}
