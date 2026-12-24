import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePlannedWorkouts } from "../data/useQuery";
import { EventDialog } from "../features/calendar/EventDialog";
import type { EventDraft } from "../features/calendar/eventForm";
import { LogFoodDialog, type FoodLogDraft } from "../features/health/nutrition/LogFoodDialog";
import { ExerciseDialog } from "../features/health/workouts/ExerciseDialog";
import { PlanWorkoutDialog, type PlanDraft } from "../features/health/workouts/PlanWorkoutDialog";
import { SessionDialog, type SessionTarget } from "../features/health/workouts/SessionDialog";
import { TaskDialog } from "../features/tasks/TaskDialog";
import type { TaskDraft } from "../features/tasks/taskForm";

/** Opens the editors of events, tasks, workouts and food from any screen (calendar, tasks, today, search). */
interface EditorsApi {
  newEvent(draft?: EventDraft): void;
  /** For a recurring event, `occurrenceDate` says which occurrence. The event of a workout opens the workout. */
  openEvent(id: string, occurrenceDate?: string | null): void;
  newTask(draft?: TaskDraft): void;
  openTask(id: string): void;
  planWorkout(draft?: PlanDraft): void;
  /** The plan, or the results once they are there. */
  openWorkout(plannedId: string): void;
  /** Results of a planned workout, or of one without a plan. */
  logWorkout(target: SessionTarget): void;
  openSession(id: string): void;
  openExercise(id: string): void;
  /** Adds food to the log or changes an entry of it. */
  logFood(draft?: FoodLogDraft): void;
}

type Editing =
  | { kind: "event"; id?: string; occurrenceDate?: string | null; draft?: EventDraft }
  | { kind: "task"; id?: string; draft?: TaskDraft }
  | { kind: "plan"; id?: string; draft?: PlanDraft }
  | { kind: "session"; target: SessionTarget }
  | { kind: "exercise"; id: string }
  | { kind: "food"; draft: FoodLogDraft }
  | null;

const EditorsContext = createContext<EditorsApi | null>(null);

export function EditorsProvider({ children }: { children: ReactNode }) {
  const [editing, setEditing] = useState<Editing>(null);
  const close = useCallback(() => setEditing(null), []);

  // The functions stay the same while the plans change, otherwise every screen would render again.
  const planned = usePlannedWorkouts();
  const latest = useRef(planned);
  useEffect(() => {
    latest.current = planned;
  }, [planned]);

  const api = useMemo<EditorsApi>(() => {
    const openWorkout = (id: string) => {
      const sessionId = latest.current.find((w) => w.id === id)?.sessionId;
      setEditing(sessionId ? { kind: "session", target: { sessionId } } : { kind: "plan", id });
    };
    return {
      newEvent: (draft) => setEditing({ kind: "event", draft }),
      openEvent: (id, occurrenceDate) => {
        const workout = latest.current.find((w) => w.eventId === id);
        if (workout) openWorkout(workout.id);
        else setEditing({ kind: "event", id, occurrenceDate });
      },
      newTask: (draft) => setEditing({ kind: "task", draft }),
      openTask: (id) => setEditing({ kind: "task", id }),
      planWorkout: (draft) => setEditing({ kind: "plan", draft }),
      openWorkout,
      logWorkout: (target) => setEditing({ kind: "session", target }),
      openSession: (sessionId) => setEditing({ kind: "session", target: { sessionId } }),
      openExercise: (id) => setEditing({ kind: "exercise", id }),
      logFood: (draft = {}) => setEditing({ kind: "food", draft }),
    };
  }, []);

  return (
    <EditorsContext.Provider value={api}>
      {children}
      {editing?.kind === "event" && <EventDialog key={editing.id ?? "new"} eventId={editing.id} occurrenceDate={editing.occurrenceDate} draft={editing.draft} onClose={close} />}
      {editing?.kind === "task" && <TaskDialog key={editing.id ?? "new"} taskId={editing.id} draft={editing.draft} onClose={close} />}
      {editing?.kind === "plan" && <PlanWorkoutDialog key={editing.id ?? "new"} plannedId={editing.id} draft={editing.draft} onClose={close} />}
      {editing?.kind === "session" && <SessionDialog target={editing.target} onClose={close} />}
      {editing?.kind === "food" && <LogFoodDialog draft={editing.draft} onClose={close} />}
      {editing?.kind === "exercise" && <ExerciseDialog exerciseId={editing.id} onClose={close} />}
    </EditorsContext.Provider>
  );
}

export function useEditors(): EditorsApi {
  const ctx = useContext(EditorsContext);
  if (!ctx) throw new Error("useEditors must be used inside EditorsProvider");
  return ctx;
}
