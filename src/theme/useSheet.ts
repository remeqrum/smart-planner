import { useSettings } from "../settings/SettingsProvider";
import { hasTopBar } from "./catalog";

/** Whether the screens are drawn as calendar sheets: ruled lines and words instead of cards, chips and tiles. */
export function useSheet(): boolean {
  return hasTopBar(useSettings().settings.themeStyle);
}
