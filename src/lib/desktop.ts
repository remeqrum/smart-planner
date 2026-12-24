import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

/** Features of the desktop shell (src-tauri/src/background.rs). In a plain browser they do nothing or log. */

export const isDesktop = isTauri();

/** Shows a system notification. */
export async function notify(title: string, body: string): Promise<void> {
  if (!isDesktop) return console.info(`[notification] ${title}: ${body}`);
  const { isPermissionGranted, requestPermission, sendNotification } = await import("@tauri-apps/plugin-notification");
  if (!(await isPermissionGranted()) && (await requestPermission()) !== "granted") return;
  sendNotification({ title, body });
}

export async function configureBackground(options: { enabled: boolean; openLabel: string; quitLabel: string }): Promise<void> {
  if (isDesktop) await invoke("configure_background", options);
}

/** Calls back regularly, also while the window is hidden. Returns a function that stops it. */
export function onReminderTick(callback: () => void): () => void {
  if (isDesktop) return onDesktopEvent("reminder-tick", callback);
  const timer = window.setInterval(callback, 15_000);
  return () => window.clearInterval(timer);
}

export function onHiddenToTray(callback: () => void): () => void {
  return isDesktop ? onDesktopEvent("hidden-to-tray", callback) : () => undefined;
}

function onDesktopEvent(name: string, callback: () => void): () => void {
  const unlisten = listen(name, callback);
  return () => void unlisten.then((stop) => stop());
}

export const autostart = {
  /** A development build cannot start on its own: it needs the dev server. */
  available: isDesktop && !import.meta.env.DEV,
  async isEnabled(): Promise<boolean> {
    return (await import("@tauri-apps/plugin-autostart")).isEnabled();
  },
  async set(enabled: boolean): Promise<void> {
    const plugin = await import("@tauri-apps/plugin-autostart");
    await (enabled ? plugin.enable() : plugin.disable());
  },
};
