import { isTauri } from "@tauri-apps/api/core";

/**
 * Minimal database client used by all repositories.
 * UI code never talks to the database directly, only through repositories
 * in this folder, so a change log for sync can be added here later.
 */
export interface DbClient {
  select<T>(sql: string, params?: unknown[]): Promise<T[]>;
  execute(sql: string, params?: unknown[]): Promise<{ rowsAffected: number }>;
}

/** Must match DB_URL in src-tauri/src/lib.rs, where migrations are registered. */
const DB_URL = "sqlite:smart-planner.db";

let clientPromise: Promise<DbClient> | null = null;

export function getDb(): Promise<DbClient> {
  clientPromise ??= createClient();
  return clientPromise;
}

async function createClient(): Promise<DbClient> {
  if (!isTauri()) {
    // Plain browser (vite dev server, UI checks): nothing is persisted.
    console.warn("Not running inside Tauri: using a no-op database, data will not be saved.");
    return {
      select: async () => [],
      execute: async () => ({ rowsAffected: 0 }),
    };
  }

  const { default: Database } = await import("@tauri-apps/plugin-sql");
  const db = await Database.load(DB_URL);
  return {
    select: (sql, params) => db.select(sql, params),
    execute: async (sql, params) => {
      const result = await db.execute(sql, params);
      return { rowsAffected: result.rowsAffected };
    },
  };
}
