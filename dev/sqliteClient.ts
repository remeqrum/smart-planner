/**
 * In-memory SQLite for tests and for the browser-only dev server.
 * Runs the same migrations as the desktop app, so repositories behave the same.
 * Never part of the app bundle.
 */
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { DbClient } from "../src/data/db";

const MIGRATIONS_DIR = resolve(process.cwd(), "src-tauri/migrations");

/** tauri-plugin-sql uses $1, $2...; SQLite binds ?1, ?2... to the same positions. */
function toSqlite(sql: string): string {
  return sql.replace(/\$(\d+)/g, "?$1");
}

function toValue(value: unknown): SQLInputValue {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "number" || typeof value === "string" || typeof value === "bigint") return value;
  return JSON.stringify(value);
}

export interface SqliteClient extends DbClient {
  close(): void;
}

export function createSqliteClient(): SqliteClient {
  const db = new DatabaseSync(":memory:");
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) db.exec(readFileSync(resolve(MIGRATIONS_DIR, file), "utf8"));

  return {
    async select<T>(sql: string, params: unknown[] = []) {
      const rows = db.prepare(toSqlite(sql)).all(...params.map(toValue));
      return rows.map((row) => ({ ...row })) as T[];
    },
    async execute(sql: string, params: unknown[] = []) {
      const result = db.prepare(toSqlite(sql)).run(...params.map(toValue));
      return { rowsAffected: Number(result.changes) };
    },
    close: () => db.close(),
  };
}
