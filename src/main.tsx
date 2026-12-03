import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/nunito";
import "./styles/index.css";
import "./i18n";
import { App } from "./app/App";
import { SettingsProvider } from "./settings/SettingsProvider";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <SettingsProvider>
      <App />
    </SettingsProvider>
  </React.StrictMode>,
);
