const TICKS = 4;

/** 1, 2 or 5 times a power of ten that is not less than `rough`. */
function roundStep(rough: number): number {
  const power = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 5, 10].map((n) => n * power).find((s) => s >= rough * 0.9999)!;
}

/** Round marks for an axis that starts at zero, in steps of `minStep`. */
export function ticksFromZero(max: number, minStep: number): number[] {
  const step = roundStep(Math.max(max / minStep / TICKS, 1)) * minStep;
  const count = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

/** Steps that read well as minutes and hours. */
const DURATION_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14_400, 36_000];

/** Round marks around the values, for lines where the change matters and not the distance to zero. */
export function ticksAround(min: number, max: number, seconds = false): number[] {
  // The same value all the time still gets a scale.
  const spread = max - min || Math.max(Math.abs(max) * 0.1, 1);
  const step = (seconds && DURATION_STEPS.find((s) => s >= spread / TICKS)) || roundStep(spread / TICKS);
  const first = Math.max(0, Math.floor((min - (max === min ? spread / 2 : 0)) / step));
  const last = Math.ceil((max + (max === min ? spread / 2 : 0)) / step);
  // Multiplying whole steps and rounding keeps 0.1 + 0.2 out of the labels.
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toFixed(6)));
}
