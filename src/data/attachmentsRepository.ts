import { notifyChange } from "./changes";
import { getDb } from "./db";
import { newId, nowUtc } from "./records";

/** A file copied into the app data folder (see saveAttachment in lib/desktop.ts). */
export interface Attachment {
  id: string;
  name: string;
  /** Bytes. */
  size: number;
}

/** Copies the file and returns the name it was stored under. */
export type StoreFile = (id: string, file: File) => Promise<string>;

export const attachmentsRepository = {
  async listForTask(taskId: string): Promise<Attachment[]> {
    const db = await getDb();
    return db.select<Attachment>("SELECT id, name, size FROM attachments WHERE task_id = $1 AND deleted_at IS NULL ORDER BY created_at, name", [taskId]);
  },

  /** The file is stored first, so a record never points at a file that failed to copy. */
  async add(taskId: string, file: File, store: StoreFile): Promise<Attachment> {
    const id = newId();
    const name = await store(id, file);
    const db = await getDb();
    const now = nowUtc();
    await db.execute("INSERT INTO attachments (id, task_id, name, size, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6)", [
      id,
      taskId,
      name,
      file.size,
      now,
      now,
    ]);
    notifyChange("tasks");
    return { id, name, size: file.size };
  },

  /** Hides the attachment. The file stays on disk, like every other deleted record. */
  async remove(id: string): Promise<void> {
    const db = await getDb();
    const now = nowUtc();
    await db.execute("UPDATE attachments SET deleted_at = $1, updated_at = $2 WHERE id = $3", [now, now, id]);
    notifyChange("tasks");
  },
};
