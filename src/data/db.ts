import { invoke, isTauri } from "@tauri-apps/api/core";

/**
 * Minimal database client used by all repositories.
 * UI code never talks to the database directly, only through repositories
 * in this folder, so a change log for sync can be added here later.
 */
export interface DbStatement {
  sql: string;
  params?: unknown[];
}

export interface DbClient {
  select<T>(sql: string, params?: unknown[]): Promise<T[]>;
  execute(sql: string, params?: unknown[]): Promise<{ rowsAffected: number }>;
  /** Runs all statements or, when one of them fails, none. */
  transaction(statements: DbStatement[]): Promise<void>;
}

/** Must match DB_URL in src-tauri/src/lib.rs, where migrations are registered. */
const DB_URL = "sqlite:smart-planner.db";

/** Served by dev/devDbPlugin.ts while `npm run dev` runs. */
const DEV_DB_PATH = "/__dev-db";

let clientPromise: Promise<DbClient> | null = null;

export function getDb(): Promise<DbClient> {
  clientPromise ??= createClient();
  return clientPromise;
}

/** Replace the client (tests use an in-memory SQLite). */
export function setDbClient(client: DbClient): void {
  clientPromise = Promise.resolve(client);
}

async function createClient(): Promise<DbClient> {
  if (isTauri()) {
    const { default: Database } = await import("@tauri-apps/plugin-sql");
    const db = await Database.load(DB_URL);
    return {
      select: (sql, params) => db.select(sql, params),
      execute: async (sql, params) => {
        const result = await db.execute(sql, params);
        return { rowsAffected: result.rowsAffected };
      },
      transaction: (statements) => invoke("db_transaction", { statements }),
    };
  }

  if (import.meta.env.DEV) {
    // Plain browser on the dev server: in-memory database that lives until the server stops.
    console.warn("Not running inside Tauri: using the dev server's in-memory database.");
    return devServerClient();
  }

  console.warn("Not running inside Tauri: using a no-op database, data will not be saved.");
  return {
    select: async () => [],
    execute: async () => ({ rowsAffected: 0 }),
    transaction: async () => undefined,
  };
}

function devServerClient(): DbClient {
  const call = async (request: { kind: "select" | "execute" | "transaction"; sql?: string; params?: unknown[]; statements?: DbStatement[] }) => {
    const res = await fetch(DEV_DB_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  };
  return {
    select: (sql, params) => call({ kind: "select", sql, params }),
    execute: (sql, params) => call({ kind: "execute", sql, params }),
    transaction: (statements) => call({ kind: "transaction", statements }),
  };
}
