import type { KeyboardEvent } from "react";

const NEXT = new Set(["ArrowRight", "ArrowDown"]);
const PREV = new Set(["ArrowLeft", "ArrowUp"]);

/**
 * Arrow-key navigation for a role="radiogroup" container (WAI-ARIA radio pattern):
 * moves focus to the next or previous radio and selects it.
 */
export function onRadioGroupKeyDown(e: KeyboardEvent<HTMLElement>): void {
  if (!NEXT.has(e.key) && !PREV.has(e.key)) return;
  const radios = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]'));
  const index = radios.indexOf(document.activeElement as HTMLElement);
  if (index < 0) return;
  e.preventDefault();
  const step = NEXT.has(e.key) ? 1 : -1;
  const next = radios[(index + step + radios.length) % radios.length];
  next.focus();
  next.click();
}
