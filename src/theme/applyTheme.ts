import { getPalette, type ColorMode, type PaletteId, type ResolvedMode, type ThemeStyleId } from "./catalog";
import { buildColorTokens } from "./tokens";

export interface ThemeChoice {
  style: ThemeStyleId;
  palette: PaletteId;
  mode: ColorMode;
}

const CACHE_KEY = "smart-planner.theme";
const darkQuery = () => window.matchMedia("(prefers-color-scheme: dark)");

export function resolveMode(mode: ColorMode): ResolvedMode {
  if (mode !== "system") return mode;
  return darkQuery().matches ? "dark" : "light";
}

/** Applies the theme to <html>: style attribute, color mode and palette tokens. */
export function applyTheme(choice: ThemeChoice): void {
  const root = document.documentElement;
  const mode = resolveMode(choice.mode);
  const tokens = buildColorTokens(getPalette(choice.palette), mode);
  for (const [name, value] of Object.entries(tokens)) root.style.setProperty(name, value);
  root.dataset.style = choice.style;
  root.dataset.mode = mode;
  root.style.colorScheme = mode;

  // Cache so the next start paints the right theme before settings load.
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(choice));
  } catch {
    // Storage unavailable: only the first frame is affected.
  }
}

export function readCachedTheme(): ThemeChoice | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as ThemeChoice) : null;
  } catch {
    return null;
  }
}

/** Calls `onChange` when the system switches between light and dark. */
export function watchSystemMode(onChange: () => void): () => void {
  const query = darkQuery();
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
