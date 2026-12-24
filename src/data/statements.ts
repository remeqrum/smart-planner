import type { DbStatement } from "./db";
import { nowUtc } from "./records";

/** Statements for records with a list of parts, which are saved as a whole in one transaction. */

/** Adds a row, or replaces the values of the one with this id and brings it back if it was deleted. */
export function putRow(table: string, row: { id: string } & Record<string, string | number | null>): DbStatement {
  const now = nowUtc();
  const names = [...Object.keys(row), "created_at", "updated_at"];
  const changed = names.filter((n) => n !== "id" && n !== "created_at").map((n) => `${n} = excluded.${n}`);
  return {
    sql: `INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map((_, i) => `$${i + 1}`).join(", ")})
      ON CONFLICT (id) DO UPDATE SET ${changed.join(", ")}, deleted_at = NULL`,
    params: [...Object.values(row), now, now],
  };
}

/** Marks the parts of a record that are not in the list any more as deleted. */
export function removeOthers(table: string, parentColumn: string, parentId: string, keep: string[]): DbStatement {
  const now = nowUtc();
  return {
    sql: `UPDATE ${table} SET deleted_at = $1, updated_at = $2
      WHERE ${parentColumn} = $3 AND deleted_at IS NULL AND id NOT IN (${keep.map((_, i) => `$${i + 4}`).join(", ")})`,
    params: [now, now, parentId, ...keep],
  };
}

export function setDeleted(table: string, ids: string[], deleted: boolean): DbStatement {
  const now = nowUtc();
  return {
    sql: `UPDATE ${table} SET deleted_at = $1, updated_at = $2 WHERE id IN (${ids.map((_, i) => `$${i + 3}`).join(", ")})`,
    params: [deleted ? now : null, now, ...ids],
  };
}

/** Rows grouped by a column, in their order. */
export function groupBy<T, K extends keyof T>(rows: T[], key: K): Map<T[K], T[]> {
  const groups = new Map<T[K], T[]>();
  for (const row of rows) {
    const group = groups.get(row[key]);
    if (group) group.push(row);
    else groups.set(row[key], [row]);
  }
  return groups;
}
