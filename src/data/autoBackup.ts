import { blobToBase64 } from "../lib/base64";
import { autoBackups, readAttachment } from "../lib/desktop";
import { todayDate } from "../lib/time";
import { createBackup, listAttachedFiles } from "./backup";
import { notifyChange } from "./changes";

/** There are up to 13 copies, so bigger files would take too much space. The user can still save them by hand. */
export const AUTO_FILES_BYTES = 25 * 1024 * 1024;

export interface AutoBackupStatus {
  folder: string;
  /** The newest first. */
  dates: string[];
  /** Why the last attempt failed. */
  error: string | null;
}

let lastError: string | null = null;

export const readAttachedFile = async (id: string, name: string) => {
  const blob = await readAttachment(id, name);
  return blob && blobToBase64(blob);
};

export async function autoBackupStatus(): Promise<AutoBackupStatus> {
  return { ...(await autoBackups.status()), error: lastError };
}

/** Saves the copy of today unless there is one. Throws when it cannot be saved. */
export async function backUpToday(): Promise<void> {
  const today = todayDate();
  const before = lastError;
  let saved = false;
  try {
    if (!(await autoBackups.status()).dates.includes(today)) {
      const size = (await listAttachedFiles()).reduce((sum, f) => sum + f.size, 0);
      const { backup } = await createBackup(size <= AUTO_FILES_BYTES ? readAttachedFile : null);
      await autoBackups.save(today, new Blob([JSON.stringify(backup)]));
      saved = true;
    }
    lastError = null;
  } catch (err) {
    lastError = String(err);
    throw err;
  } finally {
    if (saved || lastError !== before) notifyChange("backups");
  }
}
