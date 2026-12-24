import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEditors } from "../../app/editors";
import { IconButton } from "../../components/ui/Button";
import { habitsRepository } from "../../data/habitsRepository";
import type { Task } from "../../data/tasksRepository";
import { doneInWeek, habitStats, weekStartOf } from "../../lib/habitStats";
import { useSettings } from "../../settings/SettingsProvider";
import { useTodayHabits } from "../habits/TodayHabits";
import { isOverdue } from "../tasks/taskFilters";
import { TaskRow } from "../tasks/TaskRow";
import { DayLeaf } from "./DayLeaf";
import { DaySchedule } from "./DaySchedule";
import { useTodayData } from "./useTodayData";

/** The day as a sheet of a tear-off calendar with the schedule and the tasks next to it. */
export function TodaySheet({ today }: { today: string }) {
  const { t } = useTranslation();
  const editors = useEditors();
  const { labels, tasks, schedule, summary, categoryMap, projectMap, tagMap, workoutMap } = useTodayData(today);

  const groups: { title: string; late?: boolean; items: Task[] }[] = [
    { title: t("today.overdue"), late: true, items: tasks.filter((task) => task.completedAt === null && isOverdue(task, today)) },
    { title: t("today.dueToday"), items: tasks.filter((task) => task.completedAt === null && !isOverdue(task, today)) },
    { title: t("today.done"), items: tasks.filter((task) => task.completedAt !== null) },
  ];

  return (
    <div className="flex h-full">
      <DayLeaf today={today} summary={summary} labels={labels} />
      <div className="@container min-w-0 flex-1 overflow-y-auto px-7 pt-4 pb-8">
        <div className="grid grid-cols-1 gap-x-10 gap-y-8 @min-[680px]:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)]">
          <DaySchedule today={today} schedule={schedule} categories={categoryMap} workouts={workoutMap} />
          <div>
            <section>
              <div className="ui-sheet-rule flex min-h-10 items-center justify-between pb-1.5">
                <h2 className="ui-sheet-title">{t("today.tasks")}</h2>
                <IconButton icon={Plus} label={t("tasks.newTask")} onClick={() => editors.newTask({ dueDate: today })} className="-mr-1.5" />
              </div>
              {tasks.length === 0 && <p className="py-3 text-ink-muted">{t("today.tasksEmpty")}</p>}
              {groups.map(
                ({ title, late, items }) =>
                  items.length > 0 && (
                    <section key={title}>
                      <h3 className={`ui-figure pt-3.5 pb-1 text-[19px] ${late ? "text-danger" : ""}`}>{title}</h3>
                      <ul>
                        {items.map((task) => (
                          <TaskRow key={task.id} task={task} today={today} projects={projectMap} tags={tagMap} onOpen={editors.openTask} plain />
                        ))}
                      </ul>
                    </section>
                  ),
              )}
            </section>
            <DayHabits today={today} />
          </div>
        </div>
      </div>
    </div>
  );
}

function DayHabits({ today }: { today: string }) {
  const { t } = useTranslation();
  const { weekStart } = useSettings().settings;
  const { due, doneOf, emptyText } = useTodayHabits(today);
  return (
    <section className="mt-6">
      <div className="ui-sheet-rule flex min-h-10 items-center justify-between pb-1.5">
        <h2 className="ui-sheet-title">{t("today.habits")}</h2>
        {due.length > 0 && <span>{t("today.doneOf", { done: due.filter((h) => doneOf(h).has(today)).length, total: due.length })}</span>}
      </div>
      {due.length === 0 ? (
        <p className="py-3 text-ink-muted">{emptyText}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-x-7 @min-[900px]:grid-cols-2">
          {due.map((habit) => {
            const done = doneOf(habit);
            const stats = habitStats(habit, done, today, weekStart);
            const note =
              habit.schedule.kind === "weekly"
                ? t("today.doneOf", { done: doneInWeek(done, weekStartOf(today, weekStart)), total: habit.schedule.times })
                : stats.current > 0
                  ? t(`habits.length.${stats.unit}`, { n: stats.current })
                  : "";
            return (
              <li key={habit.id} className="ui-sheet-row">
                <label className="flex cursor-pointer items-center gap-3 py-2.5">
                  <input type="checkbox" className="ui-checkbox" checked={done.has(today)} onChange={(e) => habitsRepository.setDone(habit.id, today, e.target.checked)} />
                  <span className={`min-w-0 flex-1 truncate font-medium ${done.has(today) ? "text-ink-muted" : ""}`}>{habit.name}</span>
                  <span className="shrink-0 text-sm text-ink-muted">{note}</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
