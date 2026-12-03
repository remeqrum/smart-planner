import { getDb } from "./db";
import { newId, nowUtc } from "./records";

interface SettingRow {
  key: string;
  value: string;
}

export const settingsRepository = {
  /** All live settings as a key to parsed JSON value map. */
  async getAll(): Promise<Record<string, unknown>> {
    const db = await getDb();
    const rows = await db.select<SettingRow>(
      "SELECT key, value FROM settings WHERE deleted_at IS NULL",
    );
    const result: Record<string, unknown> = {};
    for (const row of rows) {
      try {
        result[row.key] = JSON.parse(row.value);
      } catch {
        // Ignore a broken value, the default will be used instead.
      }
    }
    return result;
  },

  async set(key: string, value: unknown): Promise<void> {
    const db = await getDb();
    const now = nowUtc();
    await db.execute(
      `INSERT INTO settings (id, key, value, created_at, updated_at, deleted_at)
       VALUES ($1, $2, $3, $4, $5, NULL)
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_at = excluded.updated_at,
         deleted_at = NULL`,
      [newId(), key, JSON.stringify(value), now, now],
    );
  },
};
