import { useEffect, useState } from "react";
import { useDataVersion, type ChangeTopic } from "./changes";
import { dayLabelTypesRepository } from "./dayLabelsRepository";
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
