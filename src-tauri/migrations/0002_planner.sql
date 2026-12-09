-- Planner MVP: events, tasks, projects, tags, checklists.
-- Same conventions as 0001: UUID ids, UTC timestamps, soft delete.

CREATE TABLE event_categories (
    id          TEXT PRIMARY KEY NOT NULL,
    name        TEXT NOT NULL,
    color       TEXT NOT NULL,
    sort_order  REAL NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);

-- Timed events use start_at/end_at (UTC instants) plus the time zone they were created in.
-- All-day events use start_date/end_date (YYYY-MM-DD, end inclusive) and leave the instants NULL.
CREATE TABLE events (
    id           TEXT PRIMARY KEY NOT NULL,
    title        TEXT NOT NULL,
    description  TEXT NOT NULL DEFAULT '',
    location     TEXT NOT NULL DEFAULT '',
    category_id  TEXT REFERENCES event_categories(id),
    all_day      INTEGER NOT NULL DEFAULT 0,
    start_at     TEXT,
    end_at       TEXT,
    start_date   TEXT,
    end_date     TEXT,
    time_zone    TEXT NOT NULL,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL,
    deleted_at   TEXT
);
CREATE INDEX events_start_at ON events(start_at);
CREATE INDEX events_start_date ON events(start_date);

CREATE TABLE projects (
    id          TEXT PRIMARY KEY NOT NULL,
    name        TEXT NOT NULL,
    color       TEXT NOT NULL,
    sort_order  REAL NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);

CREATE TABLE tags (
    id          TEXT PRIMARY KEY NOT NULL,
    name        TEXT NOT NULL,
    color       TEXT NOT NULL,
    sort_order  REAL NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);

-- due_date is the local deadline date. due_at is set only when the deadline has a time.
CREATE TABLE tasks (
    id            TEXT PRIMARY KEY NOT NULL,
    title         TEXT NOT NULL,
    description   TEXT NOT NULL DEFAULT '',
    project_id    TEXT REFERENCES projects(id),
    priority      INTEGER NOT NULL DEFAULT 0, -- 0 none, 1 low, 2 medium, 3 high
    due_date      TEXT,
    due_at        TEXT,
    time_zone     TEXT NOT NULL,
    completed_at  TEXT,
    sort_order    REAL NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL,
    deleted_at    TEXT
);
CREATE INDEX tasks_due_date ON tasks(due_date);
CREATE INDEX tasks_project ON tasks(project_id);

CREATE TABLE task_tags (
    id          TEXT PRIMARY KEY NOT NULL,
    task_id     TEXT NOT NULL REFERENCES tasks(id),
    tag_id      TEXT NOT NULL REFERENCES tags(id),
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT,
    UNIQUE (task_id, tag_id)
);

CREATE TABLE checklist_items (
    id          TEXT PRIMARY KEY NOT NULL,
    task_id     TEXT NOT NULL REFERENCES tasks(id),
    title       TEXT NOT NULL,
    done        INTEGER NOT NULL DEFAULT 0,
    sort_order  REAL NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);
CREATE INDEX checklist_items_task ON checklist_items(task_id);
