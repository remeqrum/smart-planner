-- Kanban statuses, time blocks, attachments, rich descriptions and habits.

-- Columns of the task board. builtin marks the three default ones: their name stays empty, and the
-- UI shows a translated name, until the user renames them. Ids are fixed, so every device has the same.
CREATE TABLE task_statuses (
    id          TEXT PRIMARY KEY NOT NULL,
    name        TEXT NOT NULL DEFAULT '',
    builtin     TEXT,
    sort_order  REAL NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);
INSERT INTO task_statuses (id, builtin, sort_order, created_at, updated_at) VALUES
    ('5b0a4c1e-6a57-4c55-9d0e-0f6f2c9b1a01', 'todo', 1, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z'),
    ('5b0a4c1e-6a57-4c55-9d0e-0f6f2c9b1a02', 'doing', 2, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z'),
    ('5b0a4c1e-6a57-4c55-9d0e-0f6f2c9b1a03', 'done', 3, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z');

-- status_id is the column of an open task; NULL means the first one. A completed task (completed_at)
-- is always in "done" and keeps its status_id for when it is reopened.
ALTER TABLE tasks ADD COLUMN status_id TEXT REFERENCES task_statuses(id);
ALTER TABLE tasks ADD COLUMN board_order REAL NOT NULL DEFAULT 0;
UPDATE tasks SET board_order = sort_order;

-- description is HTML from now on: wrap the plain text of older tasks.
UPDATE tasks
   SET description = '<p>' || REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(description,
         '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), CHAR(13), ''), CHAR(10), '</p><p>') || '</p>'
 WHERE description <> '';

-- Time planned for a task. The end can be on the next day.
CREATE TABLE time_blocks (
    id          TEXT PRIMARY KEY NOT NULL,
    task_id     TEXT NOT NULL REFERENCES tasks(id),
    start_at    TEXT NOT NULL,
    end_at      TEXT NOT NULL,
    time_zone   TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);
CREATE INDEX time_blocks_start_at ON time_blocks(start_at);
CREATE INDEX time_blocks_task ON time_blocks(task_id);

-- The file itself is stored as attachments/<id>/<name> next to the database.
CREATE TABLE attachments (
    id          TEXT PRIMARY KEY NOT NULL,
    task_id     TEXT NOT NULL REFERENCES tasks(id),
    name        TEXT NOT NULL,
    size        INTEGER NOT NULL,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);
CREATE INDEX attachments_task ON attachments(task_id);

-- schedule: 'daily', 'weekdays' (weekdays is a JSON array, 1 = Monday) or 'weekly' (times_per_week).
CREATE TABLE habits (
    id              TEXT PRIMARY KEY NOT NULL,
    name            TEXT NOT NULL,
    color           TEXT NOT NULL,
    schedule        TEXT NOT NULL,
    weekdays        TEXT NOT NULL DEFAULT '[]',
    times_per_week  INTEGER NOT NULL DEFAULT 1,
    start_date      TEXT NOT NULL,
    sort_order      REAL NOT NULL DEFAULT 0,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL,
    deleted_at      TEXT
);

-- A live row means the habit was done on that local date.
CREATE TABLE habit_logs (
    id          TEXT PRIMARY KEY NOT NULL,
    habit_id    TEXT NOT NULL REFERENCES habits(id),
    date        TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);
CREATE UNIQUE INDEX habit_logs_day ON habit_logs(habit_id, date);
