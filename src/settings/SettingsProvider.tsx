import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { settingsRepository } from "../data/settingsRepository";
import i18n from "../i18n";
import { applyTheme, watchSystemMode } from "../theme/applyTheme";
import { settingsFromStored, type AppSettings } from "./model";
import { systemDefaults } from "./systemDefaults";

interface SettingsContextValue {
  settings: AppSettings;
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

type LoadState = { status: "loading" } | { status: "ready" } | { status: "error"; message: string };

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(() => systemDefaults());
  const [load, setLoad] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    settingsRepository
      .getAll()
      .then(async (stored) => {
        const loaded = settingsFromStored(stored);
        await i18n.changeLanguage(loaded.language);
        if (cancelled) return;
        setSettings(loaded);
        setLoad({ status: "ready" });
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoad({ status: "error", message: String(err) });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateSetting = useCallback<SettingsContextValue["updateSetting"]>(async (key, value) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    if (key === "language") await i18n.changeLanguage(value as string);
    await settingsRepository.set(key, value);
  }, []);

  const value = useMemo(() => ({ settings, updateSetting }), [settings, updateSetting]);

  useEffect(() => {
    document.documentElement.lang = settings.language;
  }, [settings.language]);

  const { themeStyle, themePalette, colorMode } = settings;
  useEffect(() => {
    if (load.status !== "ready") return;
    const apply = () => applyTheme({ style: themeStyle, palette: themePalette, mode: colorMode });
    apply();
    return colorMode === "system" ? watchSystemMode(apply) : undefined;
  }, [load.status, themeStyle, themePalette, colorMode]);

  if (load.status === "loading") {
    return <div className="grid h-full place-items-center text-ink-muted">{i18n.t("app.loading")}</div>;
  }
  if (load.status === "error") {
    return (
      <div className="grid h-full place-items-center p-8 text-center">
        <div>
          <p className="font-extrabold text-danger">{i18n.t("app.loadError")}</p>
          <p className="mt-2 text-sm text-ink-muted">{load.message}</p>
        </div>
      </div>
    );
  }

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside SettingsProvider");
  return ctx;
}
