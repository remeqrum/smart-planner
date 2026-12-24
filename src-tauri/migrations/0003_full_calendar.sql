-- Full calendar: recurrence, changed occurrences, reminders, day labels.

-- rrule is an RFC 5545 rule without DTSTART, e.g. "FREQ=WEEKLY;BYDAY=MO,WE". The event itself is
-- the first occurrence. UNTIL is a plain local date (YYYYMMDD, inclusive) in the event's time zone.
-- reminders is a JSON array of minutes before the start; for all-day events the start counts as 09:00.
ALTER TABLE events ADD COLUMN rrule TEXT;
ALTER TABLE events ADD COLUMN reminders TEXT NOT NULL DEFAULT '[]';

-- One occurrence of a recurring event that was cancelled or changed. occurrence_date is the date
-- the rule gives for it, in the event's time zone. A changed occurrence has its own copy of all fields.
CREATE TABLE event_exceptions (
    id               TEXT PRIMARY KEY NOT NULL,
    event_id         TEXT NOT NULL REFERENCES events(id),
    occurrence_date  TEXT NOT NULL,
    cancelled        INTEGER NOT NULL DEFAULT 0,
    title            TEXT NOT NULL DEFAULT '',
    description      TEXT NOT NULL DEFAULT '',
    location         TEXT NOT NULL DEFAULT '',
    category_id      TEXT REFERENCES event_categories(id),
    all_day          INTEGER NOT NULL DEFAULT 0,
    start_at         TEXT,
    end_at           TEXT,
    start_date       TEXT,
    end_date         TEXT,
    time_zone        TEXT NOT NULL,
    reminders        TEXT NOT NULL DEFAULT '[]',
    created_at       TEXT NOT NULL,
    updated_at       TEXT NOT NULL,
    deleted_at       TEXT
);
CREATE UNIQUE INDEX event_exceptions_occurrence
    ON event_exceptions(event_id, occurrence_date) WHERE deleted_at IS NULL;

-- Completing a repeating task creates the next one; spawned_from is the task it came from.
ALTER TABLE tasks ADD COLUMN rrule TEXT;
ALTER TABLE tasks ADD COLUMN spawned_from TEXT REFERENCES tasks(id);

CREATE TABLE day_label_types (
    id          TEXT PRIMARY KEY NOT NULL,
    name        TEXT NOT NULL,
    color       TEXT NOT NULL,
    sort_order  REAL NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);

-- A label on a day or a range of days (YYYY-MM-DD, end inclusive).
CREATE TABLE day_labels (
    id          TEXT PRIMARY KEY NOT NULL,
    type_id     TEXT NOT NULL REFERENCES day_label_types(id),
    start_date  TEXT NOT NULL,
    end_date    TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);
CREATE INDEX day_labels_start ON day_labels(start_date);
