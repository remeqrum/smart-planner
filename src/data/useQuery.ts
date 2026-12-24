import { useEffect, useState } from "react";
import { useDataVersion, type ChangeTopic } from "./changes";
import { dayLabelTypesRepository } from "./dayLabelsRepository";
import { habitsRepository, type Habit, type HabitLogs } from "./habitsRepository";
import { taskStatusesRepository, type TaskStatus } from "./taskStatusesRepository";
import { eventCategoriesRepository, projectsRepository, tagsRepository, type ColorItem } from "./colorListRepository";

/**
 * Loads data from a repository and reloads it when one of the topics changes
 * or when `key` changes. Returns `initial` until the first load finishes.
 */
export function useQuery<T>(load: () => Promise<T>, initial: T, topics: ChangeTopic[], key = ""): T {
  const version = useDataVersion(...topics);
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    let alive = true;
    load()
      .then((v) => alive && setValue(v))
      .catch((err: unknown) => console.error(err));
    return () => {
      alive = false;
    };
    // `load` is usually an inline closure: reloading is driven by version and key only.
  }, [version, key]);
  return value;
}

const NONE: ColorItem[] = [];

export const useEventCategories = () => useQuery(() => eventCategoriesRepository.list(), NONE, ["eventCategories"]);
export const useDayLabelTypes = () => useQuery(() => dayLabelTypesRepository.list(), NONE, ["dayLabels"]);
export const useProjects = () => useQuery(() => projectsRepository.list(), NONE, ["projects"]);
export const useTags = () => useQuery(() => tagsRepository.list(), NONE, ["tags"]);

const NO_STATUSES: TaskStatus[] = [];
export const useTaskStatuses = () => useQuery(() => taskStatusesRepository.list(), NO_STATUSES, ["taskStatuses"]);

const NO_HABITS: { habits: Habit[]; logs: HabitLogs } = { habits: [], logs: new Map() };
const loadHabits = async () => {
  const [habits, logs] = await Promise.all([habitsRepository.list(), habitsRepository.listLogs()]);
  return { habits, logs };
};
/** Habits with the dates they were done on. */
export const useHabits = () => useQuery(loadHabits, NO_HABITS, ["habits"]);
