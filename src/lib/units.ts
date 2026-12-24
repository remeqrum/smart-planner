/** Values are stored in kg, meters and cm. The user may see them in pounds, miles and inches. */

export const UNIT_SYSTEMS = ["metric", "imperial"] as const;
export type UnitSystem = (typeof UNIT_SYSTEMS)[number];
export type Quantity = "weight" | "distance" | "length";

const KG_IN_LB = 0.45359237;
const M_IN_MILE = 1609.344;
const CM_IN_INCH = 2.54;

/** Stored amount of one shown unit, and the decimals that are shown. */
const FACTORS: Record<UnitSystem, Record<Quantity, { factor: number; digits: number }>> = {
  metric: { weight: { factor: 1, digits: 2 }, distance: { factor: 1000, digits: 2 }, length: { factor: 1, digits: 1 } },
  imperial: { weight: { factor: KG_IN_LB, digits: 1 }, distance: { factor: M_IN_MILE, digits: 2 }, length: { factor: CM_IN_INCH, digits: 1 } },
};

const round = (value: number, digits: number) => Math.round(value * 10 ** digits + Number.EPSILON) / 10 ** digits;

/** The number to show or to edit. */
export function toShown(value: number, quantity: Quantity, system: UnitSystem): number {
  const { factor, digits } = FACTORS[system][quantity];
  return round(value / factor, digits);
}

/** The number to store. Metric values stay as they were typed. */
export function toStored(shown: number, quantity: Quantity, system: UnitSystem): number {
  return round(shown * FACTORS[system][quantity].factor, 4);
}
