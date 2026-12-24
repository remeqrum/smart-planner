import { notifyChange } from "./changes";
import { getDb } from "./db";
import { newId, nowUtc } from "./records";

/** Time planned for a task. */
export interface TimeBlock {
  id: string;
  taskId: string;
  /** UTC instants. */
  start: string;
  end: string;
  timeZone: string;
}

export type TimeBlockInput = Omit<TimeBlock, "id">;

/** A block together with what the calendar shows about its task. */
export interface TaskBlock extends TimeBlock {
  title: string;
  done: boolean;
  projectId: string | null;
}

interface Row {
  id: string;
  task_id: string;
  start_at: string;
  end_at: string;
  time_zone: string;
  title: string;
  completed_at: string | null;
  project_id: string | null;
}

// Blocks of a deleted task are hidden and come back with it.
const SELECT_BLOCKS = `
  SELECT b.id, b.task_id, b.start_at, b.end_at, b.time_zone, t.title, t.completed_at, t.project_id
  FROM time_blocks b JOIN tasks t ON t.id = b.task_id AND t.deleted_at IS NULL
  WHERE b.deleted_at IS NULL`;

const fromRow = (row: Row): TaskBlock => ({
  id: row.id,
  taskId: row.task_id,
  start: row.start_at,
  end: row.end_at,
  timeZone: row.time_zone,
  title: row.title,
  done: row.completed_at !== null,
  projectId: row.project_id,
});

export const timeBlocksRepository = {
  /** Blocks that overlap the range of instants (end exclusive), by start. */
  async listInRange(startInstant: string, endInstant: string): Promise<TaskBlock[]> {
    const db = await getDb();
    const rows = await db.select<Row>(`${SELECT_BLOCKS} AND b.start_at < $1 AND b.end_at > $2 ORDER BY b.start_at, t.title`, [endInstant, startInstant]);
    return rows.map(fromRow);
  },

  async listForTask(taskId: string): Promise<TaskBlock[]> {
    const db = await getDb();
    const rows = await db.select<Row>(`${SELECT_BLOCKS} AND b.task_id = $1 ORDER BY b.start_at`, [taskId]);
    return rows.map(fromRow);
  },

  async get(id: string): Promise<TaskBlock | null> {
    const db = await getDb();
    const rows = await db.select<Row>(`${SELECT_BLOCKS} AND b.id = $1`, [id]);
    return rows[0] ? fromRow(rows[0]) : null;
  },

  /** Ids of tasks that have a block ending after the given moment. */
  async plannedTaskIds(after: string): Promise<string[]> {
    const db = await getDb();
    const rows = await db.select<{ task_id: string }>("SELECT DISTINCT task_id FROM time_blocks WHERE deleted_at IS NULL AND end_at > $1", [after]);
    return rows.map((r) => r.task_id);
  },

  async create(input: TimeBlockInput): Promise<string> {
    const db = await getDb();
    const id = newId();
    const now = nowUtc();
    await db.execute(
      `INSERT INTO time_blocks (id, task_id, start_at, end_at, time_zone, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, input.taskId, input.start, input.end, input.timeZone, now, now],
    );
    notifyChange("timeBlocks");
    return id;
  },

  async move(id: string, { start, end, timeZone }: Pick<TimeBlock, "start" | "end" | "timeZone">): Promise<void> {
    const db = await getDb();
    await db.execute("UPDATE time_blocks SET start_at = $1, end_at = $2, time_zone = $3, updated_at = $4 WHERE id = $5", [
      start,
      end,
      timeZone,
      nowUtc(),
      id,
    ]);
    notifyChange("timeBlocks");
  },

  async remove(id: string): Promise<void> {
    const db = await getDb();
    const now = nowUtc();
    await db.execute("UPDATE time_blocks SET deleted_at = $1, updated_at = $2 WHERE id = $3", [now, now, id]);
    notifyChange("timeBlocks");
  },

  async restore(id: string): Promise<void> {
    const db = await getDb();
    await db.execute("UPDATE time_blocks SET deleted_at = NULL, updated_at = $1 WHERE id = $2", [nowUtc(), id]);
    notifyChange("timeBlocks");
  },
};
