/** Everyday activity besides workouts, with the MET of the Compendium of Physical Activities. */
export const ACTIVITIES = {
  walking: 3.5,
  briskWalking: 4.8,
  hiking: 6,
  running: 9.8,
  cycling: 5.8,
  fastCycling: 8,
  swimming: 5.8,
  gardening: 3.8,
  mowing: 5.5,
  housework: 3.3,
  snow: 5.3,
  carrying: 5.8,
  stairs: 4,
  dancing: 5,
  skating: 7,
  skiing: 7,
  football: 7,
  basketball: 6.5,
  volleyball: 4,
  tennis: 7.3,
  tableTennis: 4,
  badminton: 5.5,
  playing: 3.5,
} as const;

export type ActivityKey = keyof typeof ACTIVITIES;
export const ACTIVITY_KEYS = Object.keys(ACTIVITIES) as ActivityKey[];
export const isActivityKey = (id: string): id is ActivityKey => Object.hasOwn(ACTIVITIES, id);

/** kcal on top of resting, which is already a part of the daily target. */
export function activityCalories(met: number, minutes: number, bodyWeight: number): number {
  return Math.round((Math.max(0, met - 1) * bodyWeight * minutes) / 60);
}
