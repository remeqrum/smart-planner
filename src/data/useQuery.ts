import { useEffect, useMemo, useState } from "react";
import { useDataVersion, type ChangeTopic } from "./changes";
import { dayLabelTypesRepository } from "./dayLabelsRepository";
import { habitsRepository, type Habit, type HabitLogs } from "./habitsRepository";
import { taskStatusesRepository, type TaskStatus } from "./taskStatusesRepository";
import { useSettings } from "../settings/SettingsProvider";
import type { Recipe } from "../lib/nutrition";
import type { Target } from "../lib/nutritionStats";
import type { PlannedWorkout, Program, WorkoutSession, WorkoutTemplate } from "../lib/workouts";
import { bodyRepository, type Measurement, type MeasurementType, type ProgressPhoto } from "./bodyRepository";
import { exercisesRepository, type Exercise } from "./exercisesRepository";
import { foodLogRepository } from "./foodLogRepository";
import { foodsRepository, type Food } from "./foodsRepository";
import { programsRepository } from "./programsRepository";
import { recipesRepository } from "./recipesRepository";
import { targetsRepository, type StoredProfile } from "./targetsRepository";
import { workoutsRepository } from "./workoutsRepository";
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

const NO_EXERCISES: Exercise[] = [];
/** All exercises in the language of the app, also hidden and deleted ones. */
export function useExercises(): { list: Exercise[]; byId: Map<string, Exercise> } {
  const { language } = useSettings().settings;
  const list = useQuery(() => exercisesRepository.list(language), NO_EXERCISES, ["exercises"], language);
  return useMemo(() => ({ list, byId: new Map(list.map((e) => [e.id, e])) }), [list]);
}

const NO_TEMPLATES: WorkoutTemplate[] = [];
const NO_PROGRAMS: Program[] = [];
const NO_PLANNED: PlannedWorkout[] = [];
const NO_SESSIONS: WorkoutSession[] = [];
export const useTemplates = () => useQuery(() => programsRepository.listTemplates(), NO_TEMPLATES, ["programs"]);
export const usePrograms = () => useQuery(() => programsRepository.listPrograms(), NO_PROGRAMS, ["programs"]);
export const usePlannedWorkouts = () => useQuery(() => workoutsRepository.listPlanned(), NO_PLANNED, ["workouts", "events"]);
/** Logged workouts, the newest first. */
export const useSessions = () => useQuery(() => workoutsRepository.listSessions(), NO_SESSIONS, ["workouts"]);

const NO_MEASUREMENTS: Measurement[] = [];
/** Body measurements, the oldest first. */
export const useMeasurements = () => useQuery(() => bodyRepository.listMeasurements(), NO_MEASUREMENTS, ["body"]);

const NO_TYPES: MeasurementType[] = [];
const NO_PHOTOS: ProgressPhoto[] = [];
export const useMeasurementTypes = () => useQuery(() => bodyRepository.listTypes(), NO_TYPES, ["body"]);
/** Progress photos, the newest first. */
export const usePhotos = () => useQuery(() => bodyRepository.listPhotos(), NO_PHOTOS, ["body"]);

const NO_FOODS: Food[] = [];
/** All foods in the language of the app, also hidden and deleted ones. */
export function useFoods(): { list: Food[]; byId: Map<string, Food> } {
  const { language } = useSettings().settings;
  const list = useQuery(() => foodsRepository.list(language), NO_FOODS, ["foods"], language);
  return useMemo(() => ({ list, byId: new Map(list.map((f) => [f.id, f])) }), [list]);
}

const NO_RECIPES: Recipe[] = [];
export const useRecipes = () => useQuery(() => recipesRepository.list(), NO_RECIPES, ["recipes"]);

const NO_TARGETS: Target[] = [];
/** Nutrition targets, the oldest first. */
export const useTargets = () => useQuery(() => targetsRepository.listTargets(), NO_TARGETS, ["nutritionTargets"]);
/** Null when the profile was not filled in, undefined while it loads. */
export const useNutritionProfile = () => useQuery<StoredProfile | null | undefined>(() => targetsRepository.getProfile(), undefined, ["nutritionTargets", "body"]);

const NO_ACTIVITY_TYPES: Awaited<ReturnType<typeof foodLogRepository.listActivityTypes>> = [];
export const useActivityTypes = () => useQuery(() => foodLogRepository.listActivityTypes(), NO_ACTIVITY_TYPES, ["activities"]);
