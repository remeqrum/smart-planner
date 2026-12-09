/**
 * Vite dev-server plugin: serves an in-memory SQLite database to the page when it runs
 * in a plain browser (npm run dev), so screens can be checked with real data.
 * Data lives until the dev server stops. Not used by the desktop app or the build.
 */
import type { Plugin } from "vite";
import { createSqliteClient, type SqliteClient } from "./sqliteClient.ts";

export const DEV_DB_PATH = "/__dev-db";

export function devDbPlugin(): Plugin {
  let client: SqliteClient | null = null;
  return {
    name: "smart-planner-dev-db",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(DEV_DB_PATH, (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }
        let body = "";
        req.on("data", (chunk: Buffer) => (body += chunk.toString("utf8")));
        req.on("end", async () => {
          try {
            const { kind, sql, params } = JSON.parse(body) as { kind: "select" | "execute"; sql: string; params?: unknown[] };
            client ??= createSqliteClient();
            const result = kind === "select" ? await client.select(sql, params) : await client.execute(sql, params);
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify(result));
          } catch (err) {
            res.statusCode = 500;
            res.end(String(err));
          }
        });
      });
    },
  };
}
