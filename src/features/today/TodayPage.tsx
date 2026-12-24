import { useToday } from "../../lib/useToday";
import { useSettings } from "../../settings/SettingsProvider";
import { hasTopBar } from "../../theme/catalog";
import { TodayCards } from "./TodayCards";
import { TodaySheet } from "./TodaySheet";

export function TodayPage() {
  const today = useToday();
  const { themeStyle } = useSettings().settings;
  return hasTopBar(themeStyle) ? <TodaySheet today={today} /> : <TodayCards today={today} />;
}
