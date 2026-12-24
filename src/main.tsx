import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/sofia-sans";
import "@fontsource-variable/sofia-sans-extra-condensed";
import "@fontsource-variable/nunito";
import "@fontsource-variable/manrope";
import "@fontsource-variable/onest";
import "@fontsource-variable/unbounded";
import "./styles/index.css";
import "./i18n";
import { App } from "./app/App";
import { BackgroundTasks } from "./app/BackgroundTasks";
import { EditorsProvider } from "./app/editors";
import { ToastProvider } from "./components/toast/ToastProvider";
import { SettingsProvider } from "./settings/SettingsProvider";
import { systemDefaults } from "./settings/systemDefaults";
import { applyTheme, readCachedTheme } from "./theme/applyTheme";

// Paint the last used theme right away; settings from the database apply it again once loaded.
const defaults = systemDefaults();
applyTheme(
  readCachedTheme() ?? { style: defaults.themeStyle, palette: defaults.themePalette, mode: defaults.colorMode },
);

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <SettingsProvider>
      <BackgroundTasks />
      <ToastProvider>
        <EditorsProvider>
          <App />
        </EditorsProvider>
      </ToastProvider>
    </SettingsProvider>
  </React.StrictMode>,
);
