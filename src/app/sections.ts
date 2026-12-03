import { CalendarDays, ChartColumn, HeartPulse, ListChecks, Repeat, Settings, Sun, type LucideIcon } from "lucide-react";

export type SectionId = "today" | "calendar" | "tasks" | "habits" | "health" | "stats" | "settings";

export interface SectionDef {
  id: SectionId;
  icon: LucideIcon;
  /** CSS color for the section accent (defined in styles/index.css). */
  color: string;
}

/** Order here is the sidebar order and the Ctrl+1...7 shortcut order. */
export const SECTIONS: readonly SectionDef[] = [
  { id: "today", icon: Sun, color: "var(--color-section-today)" },
  { id: "calendar", icon: CalendarDays, color: "var(--color-section-calendar)" },
  { id: "tasks", icon: ListChecks, color: "var(--color-section-tasks)" },
  { id: "habits", icon: Repeat, color: "var(--color-section-habits)" },
  { id: "health", icon: HeartPulse, color: "var(--color-section-health)" },
  { id: "stats", icon: ChartColumn, color: "var(--color-section-stats)" },
  { id: "settings", icon: Settings, color: "var(--color-section-settings)" },
];

export function getSection(id: SectionId): SectionDef {
  return SECTIONS.find((s) => s.id === id) ?? SECTIONS[0];
}
