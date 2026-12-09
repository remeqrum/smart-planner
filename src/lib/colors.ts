/** Colors the user can pick for categories, projects and tags. */
export const PRESET_COLORS = [
  { id: "red", hex: "#ef4444" },
  { id: "orange", hex: "#f97316" },
  { id: "amber", hex: "#f59e0b" },
  { id: "lime", hex: "#84cc16" },
  { id: "green", hex: "#22c55e" },
  { id: "teal", hex: "#14b8a6" },
  { id: "cyan", hex: "#06b6d4" },
  { id: "blue", hex: "#3b82f6" },
  { id: "indigo", hex: "#6366f1" },
  { id: "violet", hex: "#8b5cf6" },
  { id: "pink", hex: "#ec4899" },
  { id: "slate", hex: "#64748b" },
] as const;

export type PresetColorId = (typeof PRESET_COLORS)[number]["id"];

/** Picks the next color so new items do not all look the same. */
export function suggestColor(usedColors: string[]): string {
  const used = new Set(usedColors.map((c) => c.toLowerCase()));
  return (PRESET_COLORS.find((c) => !used.has(c.hex)) ?? PRESET_COLORS[usedColors.length % PRESET_COLORS.length]).hex;
}
