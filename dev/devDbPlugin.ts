/**
 * Vite dev-server plugin: serves an in-memory SQLite database to the page when it runs
 * in a plain browser (npm run dev), so screens can be checked with real data.
 * Data lives until the dev server stops. Not used by the desktop app or the build.
 */
import type { IncomingHttpHeaders } from "node:http";
import type { Plugin } from "vite";
import type { DbStatement } from "../src/data/db.ts";
import { createSqliteClient, type SqliteClient } from "./sqliteClient.ts";

export const DEV_DB_PATH = "/__dev-db";

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** SQL can write files, so other sites open in the same browser must not reach it. */
function isOwnPage(headers: IncomingHttpHeaders): boolean {
  const { host = "", origin, "content-type": type = "" } = headers;
  return LOCAL_HOST.test(host) && origin === `http://${host}` && type.startsWith("application/json");
}

export function devDbPlugin(): Plugin {
  let client: SqliteClient | null = null;
  return {
    name: "smart-planner-dev-db",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(DEV_DB_PATH, (req, res) => {
        if (req.method !== "POST" || !isOwnPage(req.headers)) {
          res.statusCode = 403;
          res.end();
          return;
        }
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", async () => {
          try {
            const body = Buffer.concat(chunks).toString("utf8");
            const { kind, sql, params, statements } = JSON.parse(body) as { kind: string; sql: string; params?: unknown[]; statements: DbStatement[] };
            client ??= createSqliteClient();
            let result: unknown = null;
            if (kind === "transaction") await client.transaction(statements);
            else result = kind === "select" ? await client.select(sql, params) : await client.execute(sql, params);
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
