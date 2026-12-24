import { NO_VALUES, type Program, type WorkoutLocation, type WorkoutTemplate } from "../lib/workouts";
import { EXERCISE_LIBRARY, libraryId } from "./exerciseLibrary";
import { newId } from "./records";

/** Ready-made programs: common, careful examples. A chosen one is copied into the programs of the user. */

export const PROGRAM_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type ProgramLevel = (typeof PROGRAM_LEVELS)[number];

export const PROGRAM_GOALS = ["muscle", "strength", "weightLoss", "endurance"] as const;
export type ProgramGoal = (typeof PROGRAM_GOALS)[number];

type Text = { ru: string; en: string };

interface PresetExercise {
  key: string;
  sets: number;
  reps?: number;
  seconds?: number;
  rest?: number;
  note?: Text;
}

interface PresetWorkout {
  name: Text;
  note?: Text;
  exercises: PresetExercise[];
}

export interface ProgramPreset {
  id: string;
  name: Text;
  description: Text;
  level: ProgramLevel;
  goals: ProgramGoal[];
  location: WorkoutLocation;
  weeks: number;
  cycleWeeks: number;
  workouts: Record<string, PresetWorkout>;
  /** The schedule of the cycle, one line per week: ISO weekday and key of the workout. */
  schedule: Record<number, string>[];
}

const reps = (key: string, sets: number, count: number, rest: number, note?: Text): PresetExercise => ({ key, sets, reps: count, rest, note });
const time = (key: string, sets: number, seconds: number, rest?: number, note?: Text): PresetExercise => ({ key, sets, seconds, rest, note });

const PER_SIDE: Text = { ru: "На каждую сторону", en: "Each side" };
const WARM_UP: Text = { ru: "Разминка", en: "Warm-up" };
const COOL_DOWN: Text = { ru: "Заминка", en: "Cool-down" };
const EASY_PACE: Text = { ru: "В темпе, в котором можно разговаривать", en: "At a pace that lets you talk" };
const ADD_WEIGHT: Text = {
  ru: "Начните с веса, который даётся легко. Когда сделаете все подходы, добавьте немного в следующий раз.",
  en: "Start with a weight that feels easy. Once you complete every set, add a little next time.",
};
const CIRCUIT: Text = {
  ru: "По кругу: по одному подходу каждого упражнения, затем следующий круг.",
  en: "As a circuit: one set of each exercise, then the next round.",
};

/** Walking and running in turns; the rest between the sets is walking. */
function runWalk(run: number, times: number, walk: number): PresetWorkout["exercises"] {
  return [time("walking", 1, 300, undefined, WARM_UP), time("running", times, run, times > 1 ? walk : undefined, times > 1 ? { ru: "Между отрезками ходьба", en: "Walk between the runs" } : EASY_PACE), time("walking", 1, 300, undefined, COOL_DOWN)];
}

const RUN_WEEKS: [run: number, times: number, walk: number][] = [
  [60, 8, 90],
  [90, 7, 90],
  [120, 6, 90],
  [180, 5, 90],
  [300, 4, 120],
  [480, 3, 120],
  [720, 2, 120],
  [1500, 1, 0],
];

export const PROGRAM_LIBRARY: readonly ProgramPreset[] = [
  {
    id: "full-body",
    name: { ru: "Всё тело для начинающих", en: "Beginner full body" },
    description: {
      ru: "Три тренировки в неделю с базовыми движениями на всё тело. Подходит, чтобы освоить технику и войти в ритм.",
      en: "Three workouts a week with basic movements for the whole body. Good for learning the technique and building a routine.",
    },
    level: "beginner",
    goals: ["muscle", "strength"],
    location: "gym",
    weeks: 8,
    cycleWeeks: 1,
    workouts: {
      A: {
        name: { ru: "Всё тело A", en: "Full body A" },
        note: ADD_WEIGHT,
        exercises: [reps("leg-press", 3, 10, 120), reps("dumbbell-bench-press", 3, 10, 90), reps("lat-pulldown", 3, 10, 90), reps("dumbbell-romanian-deadlift", 3, 10, 90), reps("lateral-raise", 2, 12, 60), time("plank", 3, 30, 60)],
      },
      B: {
        name: { ru: "Всё тело B", en: "Full body B" },
        note: ADD_WEIGHT,
        exercises: [reps("goblet-squat", 3, 10, 120), reps("dumbbell-shoulder-press", 3, 10, 90), reps("seated-cable-row", 3, 10, 90), reps("lying-leg-curl", 3, 12, 60), reps("triceps-pushdown", 2, 12, 60), reps("dead-bug", 3, 10, 60, PER_SIDE)],
      },
      C: {
        name: { ru: "Всё тело C", en: "Full body C" },
        note: ADD_WEIGHT,
        exercises: [reps("leg-press", 3, 12, 120), reps("chest-fly-machine", 3, 12, 60), reps("dumbbell-row", 3, 10, 90, PER_SIDE), reps("back-extension", 3, 12, 60), reps("dumbbell-curl", 2, 12, 60), reps("standing-calf-raise", 3, 12, 60)],
      },
    },
    schedule: [{ 1: "A", 3: "B", 5: "C" }],
  },
  {
    id: "five-by-five",
    name: { ru: "Сила 5×5", en: "Strength 5×5" },
    description: {
      ru: "Две тренировки чередуются через день, в каждой три тяжёлых базовых упражнения. Вес растёт понемногу после каждой удачной тренировки.",
      en: "Two workouts take turns, each with three heavy basic lifts. The weight grows a little after every successful workout.",
    },
    level: "intermediate",
    goals: ["strength"],
    location: "gym",
    weeks: 12,
    cycleWeeks: 2,
    workouts: {
      A: { name: { ru: "5×5 A", en: "5×5 A" }, note: ADD_WEIGHT, exercises: [reps("back-squat", 5, 5, 180), reps("bench-press", 5, 5, 180), reps("barbell-row", 5, 5, 180)] },
      B: {
        name: { ru: "5×5 B", en: "5×5 B" },
        note: ADD_WEIGHT,
        exercises: [reps("back-squat", 5, 5, 180), reps("overhead-press", 5, 5, 180), reps("deadlift", 1, 5, 180, { ru: "Один рабочий подход после разминочных", en: "One working set after the warm-up sets" })],
      },
    },
    schedule: [
      { 1: "A", 3: "B", 5: "A" },
      { 1: "B", 3: "A", 5: "B" },
    ],
  },
  {
    id: "upper-lower",
    name: { ru: "Верх и низ", en: "Upper / lower" },
    description: {
      ru: "Четыре тренировки в неделю: верх и низ тела по два раза. Для тех, кто уверенно делает базовые упражнения.",
      en: "Four workouts a week: upper and lower body twice each. For those who are confident with the basic lifts.",
    },
    level: "intermediate",
    goals: ["muscle", "strength"],
    location: "gym",
    weeks: 8,
    cycleWeeks: 1,
    workouts: {
      upperA: {
        name: { ru: "Верх A", en: "Upper A" },
        exercises: [reps("bench-press", 4, 6, 150), reps("barbell-row", 4, 6, 150), reps("dumbbell-shoulder-press", 3, 10, 90), reps("lat-pulldown", 3, 10, 90), reps("hammer-curl", 3, 12, 60), reps("triceps-pushdown", 3, 12, 60)],
      },
      lowerA: {
        name: { ru: "Низ A", en: "Lower A" },
        exercises: [reps("back-squat", 4, 6, 180), reps("romanian-deadlift", 3, 8, 120), reps("leg-extension", 3, 12, 60), reps("standing-calf-raise", 4, 12, 60), reps("cable-crunch", 3, 12, 60)],
      },
      upperB: {
        name: { ru: "Верх B", en: "Upper B" },
        exercises: [reps("incline-dumbbell-press", 4, 10, 90), reps("seated-cable-row", 4, 10, 90), reps("lateral-raise", 3, 15, 60), reps("face-pull", 3, 15, 60), reps("barbell-curl", 3, 10, 60), reps("skull-crusher", 3, 10, 60)],
      },
      lowerB: {
        name: { ru: "Низ B", en: "Lower B" },
        exercises: [reps("deadlift", 3, 5, 180), reps("bulgarian-split-squat", 3, 10, 90, PER_SIDE), reps("lying-leg-curl", 3, 12, 60), reps("seated-calf-raise", 4, 15, 60), reps("hanging-knee-raise", 3, 12, 60)],
      },
    },
    schedule: [{ 1: "upperA", 2: "lowerA", 4: "upperB", 5: "lowerB" }],
  },
  {
    id: "push-pull-legs",
    name: { ru: "Жим, тяга, ноги", en: "Push / pull / legs" },
    description: {
      ru: "Шесть тренировок в неделю, каждая группа мышц дважды. Большой объём, нужен опыт и хорошее восстановление.",
      en: "Six workouts a week, every muscle group twice. A high volume that needs experience and good recovery.",
    },
    level: "advanced",
    goals: ["muscle"],
    location: "gym",
    weeks: 8,
    cycleWeeks: 1,
    workouts: {
      push: {
        name: { ru: "Жимовая", en: "Push" },
        exercises: [reps("bench-press", 4, 8, 120), reps("incline-dumbbell-press", 3, 10, 90), reps("dumbbell-shoulder-press", 3, 10, 90), reps("lateral-raise", 3, 15, 60), reps("triceps-pushdown", 3, 12, 60), reps("overhead-triceps-extension", 2, 12, 60)],
      },
      pull: {
        name: { ru: "Тяговая", en: "Pull" },
        exercises: [reps("pull-up", 4, 8, 120), reps("barbell-row", 3, 8, 120), reps("seated-cable-row", 3, 10, 90), reps("face-pull", 3, 15, 60), reps("barbell-curl", 3, 10, 60), reps("hammer-curl", 2, 12, 60)],
      },
      legs: {
        name: { ru: "Ноги", en: "Legs" },
        exercises: [reps("back-squat", 4, 8, 150), reps("romanian-deadlift", 3, 10, 120), reps("leg-press", 3, 12, 90), reps("lying-leg-curl", 3, 12, 60), reps("standing-calf-raise", 4, 12, 60), reps("cable-crunch", 3, 12, 60)],
      },
    },
    schedule: [{ 1: "push", 2: "pull", 3: "legs", 4: "push", 5: "pull", 6: "legs" }],
  },
  {
    id: "gym-weight-loss",
    name: { ru: "Силовые и кардио для снижения веса", en: "Weights and cardio for weight loss" },
    description: {
      ru: "Три тренировки в неделю: короткая силовая часть на всё тело и спокойное кардио в конце.",
      en: "Three workouts a week: a short strength part for the whole body and steady cardio at the end.",
    },
    level: "beginner",
    goals: ["weightLoss"],
    location: "gym",
    weeks: 8,
    cycleWeeks: 2,
    workouts: {
      A: {
        name: { ru: "Силовая и велотренажёр", en: "Weights and bike" },
        exercises: [reps("leg-press", 3, 12, 60), reps("dumbbell-bench-press", 3, 12, 60), reps("lat-pulldown", 3, 12, 60), time("plank", 3, 30, 45), time("stationary-bike", 1, 1200, undefined, EASY_PACE)],
      },
      B: {
        name: { ru: "Силовая и эллипс", en: "Weights and elliptical" },
        exercises: [reps("goblet-squat", 3, 12, 60), reps("seated-cable-row", 3, 12, 60), reps("dumbbell-shoulder-press", 3, 12, 60), reps("glute-bridge", 3, 15, 45), time("elliptical", 1, 1200, undefined, EASY_PACE)],
      },
    },
    schedule: [
      { 1: "A", 3: "B", 5: "A" },
      { 1: "B", 3: "A", 5: "B" },
    ],
  },
  {
    id: "gym-endurance",
    name: { ru: "Кардиобаза в зале", en: "Cardio base in the gym" },
    description: {
      ru: "Три спокойные тренировки в неделю на разных тренажёрах. Развивает выносливость без ударной нагрузки каждый день.",
      en: "Three steady workouts a week on different machines. Builds endurance without impact every day.",
    },
    level: "beginner",
    goals: ["endurance"],
    location: "gym",
    weeks: 6,
    cycleWeeks: 1,
    workouts: {
      bike: { name: { ru: "Велотренажёр", en: "Bike" }, exercises: [time("stationary-bike", 1, 1800, undefined, EASY_PACE), time("plank", 3, 30, 45)] },
      row: {
        name: { ru: "Гребля отрезками", en: "Rowing intervals" },
        exercises: [time("walking", 1, 300, undefined, WARM_UP), time("rowing-machine", 5, 180, 90), time("walking", 1, 300, undefined, COOL_DOWN)],
      },
      mix: { name: { ru: "Дорожка и эллипс", en: "Treadmill and elliptical" }, exercises: [time("elliptical", 1, 900, undefined, EASY_PACE), time("treadmill", 1, 900, undefined, EASY_PACE)] },
    },
    schedule: [{ 1: "bike", 3: "row", 6: "mix" }],
  },
  {
    id: "home-bands",
    name: { ru: "Всё тело дома с резинками", en: "Home full body with bands" },
    description: {
      ru: "Нужны только резинки и коврик. Две тренировки чередуются три раза в неделю.",
      en: "All you need is resistance bands and a mat. Two workouts take turns three times a week.",
    },
    level: "beginner",
    goals: ["muscle", "strength"],
    location: "home",
    weeks: 8,
    cycleWeeks: 2,
    workouts: {
      A: {
        name: { ru: "Дома A", en: "Home A" },
        exercises: [reps("band-squat", 3, 15, 60), reps("push-up", 3, 10, 60), reps("band-row", 3, 15, 60), reps("band-shoulder-press", 3, 12, 60), reps("glute-bridge", 3, 15, 45), time("plank", 3, 30, 45)],
      },
      B: {
        name: { ru: "Дома B", en: "Home B" },
        exercises: [reps("reverse-lunge", 3, 10, 60, PER_SIDE), reps("band-chest-press", 3, 15, 60), reps("band-romanian-deadlift", 3, 15, 60), reps("band-pull-apart", 3, 15, 45), reps("band-curl", 2, 15, 45), reps("band-triceps-extension", 2, 15, 45), reps("dead-bug", 3, 10, 45, PER_SIDE)],
      },
    },
    schedule: [
      { 1: "A", 3: "B", 5: "A" },
      { 1: "B", 3: "A", 5: "B" },
    ],
  },
  {
    id: "home-weight-loss",
    name: { ru: "Домашние интервалы для снижения веса", en: "Home intervals for weight loss" },
    description: {
      ru: "Короткие тренировки по кругу: 30 секунд работы, 30 секунд отдыха. Хватит коврика и немного места.",
      en: "Short circuits: 30 seconds of work, 30 seconds of rest. A mat and a little space are enough.",
    },
    level: "beginner",
    goals: ["weightLoss"],
    location: "home",
    weeks: 6,
    cycleWeeks: 2,
    workouts: {
      A: {
        name: { ru: "Интервалы A", en: "Intervals A" },
        note: CIRCUIT,
        exercises: [time("jumping-jacks", 3, 30, 30), reps("bodyweight-squat", 3, 15, 30), time("mountain-climbers", 3, 30, 30), reps("glute-bridge", 3, 15, 30), time("shadow-boxing", 3, 30, 30), time("plank", 3, 30, 30)],
      },
      B: {
        name: { ru: "Интервалы B", en: "Intervals B" },
        note: CIRCUIT,
        exercises: [time("high-knees", 3, 30, 30), reps("knee-push-up", 3, 10, 30), reps("reverse-lunge", 3, 10, 30, PER_SIDE), time("skater-jumps", 3, 30, 30), reps("crunch", 3, 15, 30), time("side-plank", 3, 20, 30, PER_SIDE)],
      },
    },
    schedule: [
      { 1: "A", 3: "B", 5: "A" },
      { 1: "B", 3: "A", 5: "B" },
    ],
  },
  {
    id: "home-endurance",
    name: { ru: "Домашние интервалы на выносливость", en: "Home intervals for endurance" },
    description: {
      ru: "Плотные круги: 40 секунд работы, 20 секунд отдыха. Для тех, кто уже занимается регулярно.",
      en: "Dense circuits: 40 seconds of work, 20 seconds of rest. For those who already train regularly.",
    },
    level: "intermediate",
    goals: ["endurance", "weightLoss"],
    location: "home",
    weeks: 6,
    cycleWeeks: 2,
    workouts: {
      A: {
        name: { ru: "Выносливость A", en: "Endurance A" },
        note: CIRCUIT,
        exercises: [time("high-knees", 4, 40, 20), time("squat-jumps", 4, 40, 20), time("mountain-climbers", 4, 40, 20), time("shadow-boxing", 4, 40, 20), time("plank-jacks", 4, 40, 20)],
      },
      B: {
        name: { ru: "Выносливость B", en: "Endurance B" },
        note: CIRCUIT,
        exercises: [time("jumping-jacks", 4, 40, 20), time("burpees", 4, 40, 20), time("skater-jumps", 4, 40, 20), reps("push-up", 4, 12, 20), time("plank", 4, 40, 20)],
      },
    },
    schedule: [
      { 1: "A", 3: "B", 5: "A" },
      { 1: "B", 3: "A", 5: "B" },
    ],
  },
  {
    id: "first-run",
    name: { ru: "Бег с нуля за 8 недель", en: "Start running in 8 weeks" },
    description: {
      ru: "Бег чередуется с ходьбой, отрезки бега растут каждую неделю. В конце 25 минут бега без остановки.",
      en: "Running takes turns with walking, and the runs get longer every week. It ends with 25 minutes without a stop.",
    },
    level: "beginner",
    goals: ["endurance", "weightLoss"],
    location: "home",
    weeks: 8,
    cycleWeeks: 8,
    workouts: Object.fromEntries(RUN_WEEKS.map(([run, times, walk], i) => [`week${i + 1}`, { name: { ru: `Бег, неделя ${i + 1}`, en: `Run, week ${i + 1}` }, exercises: runWalk(run, times, walk) }])),
    schedule: RUN_WEEKS.map((_, i) => ({ 1: `week${i + 1}`, 3: `week${i + 1}`, 6: `week${i + 1}` })),
  },
];

const NUMBERS = new Map(EXERCISE_LIBRARY.map((e) => [e.key, e.number]));

/** A ready-made program as a program of the user, in one language and with new ids. */
export function programFromPreset(preset: ProgramPreset, language: "ru" | "en"): Program {
  const programId = newId();
  const templates = Object.entries(preset.workouts).map(([key, workout]) => {
    const template: WorkoutTemplate = {
      id: newId(),
      programId,
      name: workout.name[language],
      note: workout.note?.[language] ?? "",
      exercises: workout.exercises.map((e) => ({
        ...NO_VALUES,
        id: newId(),
        exerciseId: libraryId(NUMBERS.get(e.key)!),
        sets: e.sets,
        reps: e.reps ?? null,
        seconds: e.seconds ?? null,
        rest: e.rest ?? null,
        note: e.note?.[language] ?? "",
      })),
    };
    return [key, template] as const;
  });
  const byKey = new Map(templates);
  return {
    id: programId,
    name: preset.name[language],
    note: preset.description[language],
    weeks: preset.weeks,
    cycleWeeks: preset.cycleWeeks,
    templates: templates.map(([, template]) => template),
    days: preset.schedule.flatMap((week, i) => Object.entries(week).map(([weekday, key]) => ({ id: newId(), week: i + 1, weekday: Number(weekday), templateId: byKey.get(key)!.id }))),
  };
}
