import { useEffect, useState, type ReactNode } from "react";
import { Bell, BellRing } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { autostart, notify } from "../../lib/desktop";
import type { AppSettings } from "../../settings/model";
import { useSettings } from "../../settings/SettingsProvider";

interface BackgroundCardProps {
  save: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  onError: (message: string) => void;
}

/** Tray, start with the system and notifications. */
export function BackgroundCard({ save, onError }: BackgroundCardProps) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  // Kept by the operating system, not in our database: the user can turn it off there too.
  const [startsWithSystem, setStartsWithSystem] = useState(false);

  useEffect(() => {
    if (autostart.available) autostart.isEnabled().then(setStartsWithSystem, console.error);
  }, []);

  const toggleAutostart = async (enabled: boolean) => {
    setStartsWithSystem(enabled);
    try {
      await autostart.set(enabled);
    } catch (err) {
      setStartsWithSystem(!enabled);
      onError(String(err));
    }
  };

  return (
    <Card title={t("settings.background")} icon={BellRing} color="var(--color-section-settings)">
      <div className="grid gap-4">
        <Toggle label={t("settings.closeToTray")} checked={settings.closeToTray} onChange={(v) => save("closeToTray", v)}>
          {t("settings.closeToTrayHint")}
        </Toggle>
        <Toggle label={t("settings.autostart")} checked={startsWithSystem} disabled={!autostart.available} onChange={toggleAutostart}>
          {t(autostart.available ? "settings.autostartHint" : "settings.autostartDev")}
        </Toggle>
        <div>
          <Button
            size="sm"
            icon={Bell}
            onClick={() => notify(t("settings.testNotificationTitle"), t("settings.testNotificationBody")).catch((err: unknown) => onError(String(err)))}
          >
            {t("settings.testNotification")}
          </Button>
        </div>
      </div>
    </Card>
  );
}

interface ToggleProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}

function Toggle({ label, checked, disabled, onChange, children }: ToggleProps) {
  return (
    <label className={`flex items-start gap-3 ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      <input type="checkbox" className="ui-checkbox mt-0.5 shrink-0" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block font-medium">{label}</span>
        <span className="block text-sm text-ink-muted">{children}</span>
      </span>
    </label>
  );
}
