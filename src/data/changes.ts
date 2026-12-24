import { useSyncExternalStore } from "react";

/**
 * Tiny change feed: repositories call notifyChange() after every write,
 * screens re-read their data when the version of a topic they use changes.
 */
export type ChangeTopic = "events" | "eventCategories" | "tasks" | "projects" | "tags" | "dayLabels" | "taskStatuses" | "timeBlocks" | "habits" | "exercises" | "programs" | "workouts" | "body" | "foods" | "recipes" | "foodLog" | "water" | "activities" | "nutritionTargets" | "backups";

const versions = new Map<ChangeTopic, number>();
const listeners = new Set<() => void>();

export function notifyChange(...topics: ChangeTopic[]): void {
  for (const topic of topics) versions.set(topic, (versions.get(topic) ?? 0) + 1);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A number that changes whenever any of the topics changes. Use it as an effect dependency. */
export function useDataVersion(...topics: ChangeTopic[]): string {
  const read = () => topics.map((t) => versions.get(t) ?? 0).join(":");
  return useSyncExternalStore(subscribe, read, read);
}
