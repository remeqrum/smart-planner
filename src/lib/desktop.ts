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

/** Opens a web, mail or phone link outside the app. */
export async function openLink(url: string): Promise<void> {
  if (!isDesktop) return void window.open(url, "_blank", "noopener");
  await (await import("@tauri-apps/plugin-opener")).openUrl(url);
}

/** In a plain browser attached files are kept in memory until the page is reloaded. */
const browserFiles = new Map<string, File>();

/** Copies a file into the app data folder (src-tauri/src/attachments.rs). Returns the name it got there. */
export async function saveAttachment(id: string, file: File): Promise<string> {
  if (!isDesktop) {
    browserFiles.set(id, file);
    return file.name;
  }
  return invoke<string>("save_attachment", new Uint8Array(await file.arrayBuffer()), {
    headers: { "x-id": id, "x-name": encodeURIComponent(file.name) },
  });
}

/** Content of a stored file, null when it is not there. */
export async function readAttachment(id: string, name: string): Promise<Blob | null> {
  if (!isDesktop) return browserFiles.get(id) ?? null;
  const content = await invoke<ArrayBuffer | null>("read_attachment", { id, name });
  return content instanceof ArrayBuffer ? new Blob([content]) : null;
}

/** Lets the user choose where to save a file. Returns false when they cancel. */
export async function exportFile(name: string, content: Blob): Promise<boolean> {
  if (isDesktop) return invoke<boolean>("export_file", new Uint8Array(await content.arrayBuffer()), { headers: { "x-name": encodeURIComponent(name) } });
  const url = URL.createObjectURL(content);
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

/** In a plain browser the copies are kept in memory. */
const browserBackups = new Map<string, Blob>();

/** Daily copies of the data (src-tauri/src/auto_backup.rs). */
export const autoBackups = {
  /** The folder and the dates of its copies, the newest first. */
  async status(): Promise<{ folder: string; dates: string[] }> {
    if (isDesktop) return invoke("auto_backup_status");
    return { folder: "-", dates: [...browserBackups.keys()].sort().reverse() };
  },
  /** Replaces the copy of the same day and removes old ones. */
  async save(date: string, content: Blob): Promise<void> {
    if (isDesktop) await invoke("save_auto_backup", new Uint8Array(await content.arrayBuffer()), { headers: { "x-date": date } });
    else browserBackups.set(date, content);
  },
  /** Returns false when the user cancels. */
  async chooseFolder(): Promise<boolean> {
    return isDesktop && invoke<boolean>("choose_backup_folder");
  },
  async openFolder(): Promise<void> {
    if (isDesktop) await invoke("open_backup_folder");
  },
};

/** Opens a stored file in its default app. Throws when the file is not there. */
export async function openAttachment(id: string, name: string): Promise<void> {
  if (isDesktop) return invoke("open_attachment", { id, name });
  const file = browserFiles.get(id);
  if (!file) throw new Error("the file is missing");
  const url = URL.createObjectURL(file);
  window.open(url, "_blank");
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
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
