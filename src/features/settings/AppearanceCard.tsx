import { Check, Palette as PaletteIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card } from "../../components/ui/Card";
import { onRadioGroupKeyDown } from "../../components/ui/radioGroup";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { useSettings } from "../../settings/SettingsProvider";
import { resolveMode } from "../../theme/applyTheme";
import { COLOR_MODES, hasTopBar, PALETTES, STYLE_DEFAULT_PALETTE, THEME_STYLES, type ThemeStyleId } from "../../theme/catalog";
import { buildColorTokens } from "../../theme/tokens";
import type { AppSettings } from "../../settings/model";

interface AppearanceCardProps {
  save: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
}

/** Theme catalog: style, palette and light/dark mode. */
export function AppearanceCard({ save }: AppearanceCardProps) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const mode = resolveMode(settings.colorMode);

  // A style comes with its own colors, unless the user has picked others.
  const selectStyle = (style: ThemeStyleId) => {
    if (settings.themePalette === STYLE_DEFAULT_PALETTE[settings.themeStyle]) save("themePalette", STYLE_DEFAULT_PALETTE[style]);
    save("themeStyle", style);
  };

  return (
    <Card title={t("settings.appearance")} icon={PaletteIcon} color="var(--color-section-settings)">
      <div className="grid gap-6">
        <div>
          <p id="theme-style-label" className="mb-2 text-sm font-semibold">
            {t("settings.style")}
          </p>
          <div
            role="radiogroup"
            aria-labelledby="theme-style-label"
            onKeyDown={onRadioGroupKeyDown}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
          >
            {THEME_STYLES.map((style) => (
              <StyleOption
                key={style}
                style={style}
                label={t(`themes.styles.${style}`)}
                selected={settings.themeStyle === style}
                onSelect={() => selectStyle(style)}
              />
            ))}
          </div>
        </div>

        <div>
          <p id="theme-palette-label" className="mb-2 text-sm font-semibold">
            {t("settings.palette")}
          </p>
          <div
            role="radiogroup"
            aria-labelledby="theme-palette-label"
            onKeyDown={onRadioGroupKeyDown}
            className="flex flex-wrap gap-3"
          >
            {PALETTES.map((palette) => {
              const selected = settings.themePalette === palette.id;
              const tokens = buildColorTokens(palette, mode);
              return (
                <button
                  key={palette.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => save("themePalette", palette.id)}
                  className="group flex w-20 cursor-pointer flex-col items-center gap-1.5 rounded-control p-1.5 text-xs font-semibold transition-[background-color] duration-150 ease-out hover:bg-surface-alt"
                >
                  <span
                    aria-hidden="true"
                    className={`relative grid size-12 place-items-center overflow-hidden rounded-full border-2 transition-[box-shadow] duration-150 ease-out ${
                      selected ? "border-ink ring-2 ring-ink ring-offset-2 ring-offset-surface" : "border-line"
                    }`}
                    style={{
                      background: `linear-gradient(135deg, ${tokens["--color-canvas"]} 0 50%, ${tokens["--color-primary"]} 50% 100%)`,
                    }}
                  >
                    {selected && (
                      <Check
                        size={18}
                        strokeWidth={3}
                        className="rounded-full p-0.5"
                        style={{ color: tokens["--color-on-primary"], backgroundColor: tokens["--color-primary"] }}
                      />
                    )}
                  </span>
                  {t(`themes.palettes.${palette.id}`)}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold">{t("settings.mode")}</p>
          <SegmentedControl
            label={t("settings.mode")}
            value={settings.colorMode}
            onChange={(v) => save("colorMode", v)}
            options={COLOR_MODES.map((m) => ({ value: m, label: t(`themes.modes.${m}`) }))}
          />
        </div>
      </div>
    </Card>
  );
}

interface StyleOptionProps {
  style: ThemeStyleId;
  label: string;
  selected: boolean;
  onSelect: () => void;
}

/** A style choice with a small live preview rendered in that style. */
function StyleOption({ style, label, selected, onSelect }: StyleOptionProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      className={`cursor-pointer rounded-control border-2 p-2 text-left transition-[border-color,box-shadow] duration-150 ease-out ${
        selected ? "border-primary ring-2 ring-primary" : "border-line hover:border-ink-muted"
      }`}
    >
      <div data-style={style} aria-hidden="true" className={`pointer-events-none flex h-24 overflow-hidden rounded-tile bg-canvas font-sans ${hasTopBar(style) ? "flex-col" : ""}`}>
        {hasTopBar(style) ? (
          <div className="ui-topbar h-4 shrink-0" />
        ) : (
          <div className="ui-sidebar flex w-9 flex-col items-center gap-1.5 py-2">
            <span className="size-3.5 rounded-[4px] bg-section-today" />
            <span className="size-3.5 rounded-[4px] bg-section-calendar" />
            <span className="size-3.5 rounded-[4px] bg-section-tasks" />
          </div>
        )}
        <div className="flex-1 p-2">
          <div className="ui-card flex h-full flex-col justify-between p-2" style={{ borderRadius: "min(var(--radius-card), 12px)" }}>
            <span className="ui-heading text-xs leading-none text-ink">Aa Бб</span>
            <span className="ui-button-primary self-start px-2 py-0.5 text-[10px]">OK</span>
          </div>
        </div>
      </div>
      <span className="mt-2 flex items-center justify-between text-sm font-semibold">
        {label}
        {selected && <Check size={16} strokeWidth={3} aria-hidden="true" className="text-ink" />}
      </span>
    </button>
  );
}
