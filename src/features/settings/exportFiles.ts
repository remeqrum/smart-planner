import type { TFunction } from "i18next";
import { createBackup } from "../../data/backup";
import { BODY_TYPES, bodyRepository } from "../../data/bodyRepository";
import { eventCategoriesRepository, projectsRepository, tagsRepository } from "../../data/colorListRepository";
import { eventsRepository } from "../../data/eventsRepository";
import { exercisesRepository } from "../../data/exercisesRepository";
import { statusIdOf, taskStatusesRepository, type TaskStatus } from "../../data/taskStatusesRepository";
import { tasksRepository, type Task } from "../../data/tasksRepository";
import { workoutsRepository } from "../../data/workoutsRepository";
import { blobToBase64 } from "../../lib/base64";
import { toCsv } from "../../lib/csv";
import { exportFile, readAttachment } from "../../lib/desktop";
import { formatDuration } from "../../lib/duration";
import { eventsToIcs } from "../../lib/ics";
import { describeRule } from "../../lib/recurrenceText";
import { htmlToText } from "../../lib/richText";
import { fromInstant, nowInstant, todayDate } from "../../lib/time";
import { toShown, type Quantity } from "../../lib/units";
import type { AppSettings } from "../../settings/model";

/** Each function returns false when the user cancelled the save dialog. */

const fileName = (what: string, extension: string) => `smart-planner-${what}-${todayDate()}.${extension}`;

export async function exportEvents(): Promise<boolean> {
  const [series, categories] = await Promise.all([eventsRepository.listAll(), eventCategoriesRepository.list()]);
  const text = eventsToIcs(series, new Map(categories.map((c) => [c.id, c.name])), nowInstant());
  return exportFile(fileName("events", "ics"), new Blob([text], { type: "text/calendar" }));
}

export async function exportTasks(t: TFunction, settings: AppSettings, statusName: (status: TaskStatus) => string): Promise<boolean> {
  const [tasks, projects, tags, statuses] = await Promise.all([tasksRepository.list(), projectsRepository.list(), tagsRepository.list(), taskStatusesRepository.list()]);
  const names = (items: { id: string; name: string }[]) => new Map(items.map((i) => [i.id, i.name]));
  const projectNames = names(projects);
  const tagNames = names(tags);
  const statusNames = names(statuses.map((s) => ({ id: s.id, name: statusName(s) })));
  // ISO dates: spreadsheets understand them in every language.
  const moment = (instant: string | null) => {
    if (!instant) return "";
    const { date, time } = fromInstant(instant);
    return `${date} ${time}`;
  };
  const row = (task: Task) => [
    task.title,
    statusNames.get(statusIdOf(task, statuses) ?? "") ?? "",
    task.priority === 0 ? "" : t(`tasks.priorities.${task.priority}`),
    task.dueDate ?? "",
    task.dueAt ? fromInstant(task.dueAt).time : "",
    projectNames.get(task.projectId ?? "") ?? "",
    task.tagIds.flatMap((id) => tagNames.get(id) ?? []).join(", "),
    task.rrule && task.dueDate ? describeRule(task.rrule, task.dueDate, t, settings.language, settings.dateFormat) : "",
    task.checklistTotal > 0 ? t("data.csv.steps", { done: task.checklistDone, total: task.checklistTotal }) : "",
    moment(task.createdAt),
    moment(task.completedAt),
    htmlToText(task.description),
  ];
  const header = (["title", "status", "priority", "due", "time", "project", "tags", "repeat", "checklist", "created", "completed", "description"] as const).map((k) => t(`data.csv.${k}`));
  return exportFile(fileName("tasks", "csv"), new Blob([toCsv([header, ...tasks.map(row)])], { type: "text/csv" }));
}

/** One row per set that was done; a workout without sets gets a row too. */
export async function exportWorkouts(t: TFunction, { language, units }: AppSettings): Promise<boolean> {
  const [sessions, exercises] = await Promise.all([workoutsRepository.listSessions(), exercisesRepository.list(language)]);
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const unit = (q: Quantity) => t(`units.${units}.${q}`);
  const shown = (value: number | null, q: Quantity) => (value === null ? "" : toShown(value, q, units));
  const rows = sessions.flatMap((s) => {
    const about = [s.date, s.title, t(`workouts.locations.${s.location}`), s.minutes ?? "", s.calories ?? "", s.note];
    const sets = s.exercises.flatMap((e) =>
      e.sets
        .filter((x) => x.done)
        .map((x, i) => [
          ...about,
          byId.get(e.exerciseId)?.name ?? "",
          i + 1,
          x.reps ?? "",
          shown(x.weight, "weight"),
          x.band ? t(`workouts.bands.${x.band}`) : "",
          x.seconds === null ? "" : formatDuration(x.seconds),
          shown(x.distance, "distance"),
          e.note,
        ]),
    );
    return sets.length > 0 ? sets : [[...about, "", "", "", "", "", "", "", ""]];
  });
  const header = [
    t("workouts.date"),
    t("workouts.workout"),
    t("workouts.location"),
    t("workouts.duration"),
    t("workouts.calories"),
    t("workouts.note"),
    t("workouts.exercise"),
    t("data.csv.set"),
    t("workouts.fields.reps"),
    t("workouts.fields.weight", { unit: unit("weight") }),
    t("workouts.fields.band"),
    t("workouts.fields.seconds"),
    t("workouts.fields.distance", { unit: unit("distance") }),
    t("data.csv.exerciseNote"),
  ];
  return exportFile(fileName("workouts", "csv"), new Blob([toCsv([header, ...rows])], { type: "text/csv" }));
}

/** One row per day, one column per measurement. */
export async function exportMeasurements(t: TFunction, { units }: AppSettings): Promise<boolean> {
  const [measurements, custom] = await Promise.all([bodyRepository.listMeasurements(), bodyRepository.listTypes()]);
  const types = [...BODY_TYPES.map((id) => ({ id: id as string, name: t(`body.types.${id}`) })), ...custom];
  const quantity = (type: string) => (type === "weight" ? "weight" : "length");
  const days = new Map<string, Map<string, number>>();
  for (const m of measurements) days.set(m.date, (days.get(m.date) ?? new Map<string, number>()).set(m.type, toShown(m.value, quantity(m.type), units)));
  const header = [t("workouts.date"), ...types.map((x) => `${x.name}, ${t(`units.${units}.${quantity(x.id)}`)}`)];
  const rows = [...days].map(([date, values]) => [date, ...types.map((x) => values.get(x.id) ?? "")]);
  return exportFile(fileName("measurements", "csv"), new Blob([toCsv([header, ...rows])], { type: "text/csv" }));
}

/** Also returns the names of attached files that are not on the disk any more. */
export async function saveBackup(withFiles: boolean): Promise<{ saved: boolean; missing: string[] }> {
  const readFile = async (id: string, name: string) => {
    const blob = await readAttachment(id, name);
    return blob && blobToBase64(blob);
  };
  const { backup, missing } = await createBackup(withFiles ? readFile : null);
  const saved = await exportFile(fileName("backup", "json"), new Blob([JSON.stringify(backup)], { type: "application/json" }));
  return { saved, missing };
}
