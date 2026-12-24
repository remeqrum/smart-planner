-- Workouts, body measurements and progress photos.

-- The built-in library is a part of the app (src/data/exerciseLibrary.ts) and has fixed ids. A row with
-- such an id changes it: an empty name only hides the exercise, a name replaces it as a whole.
-- That is why the ids of exercises in other tables are not foreign keys.
-- Lists (muscles, equipment) are JSON arrays of the keys from src/lib/workouts.ts.
CREATE TABLE exercises (
    id                 TEXT PRIMARY KEY NOT NULL,
    name               TEXT NOT NULL DEFAULT '',
    type               TEXT NOT NULL DEFAULT 'weight', -- weight, bodyweight, time, cardio
    primary_muscles    TEXT NOT NULL DEFAULT '[]',
    secondary_muscles  TEXT NOT NULL DEFAULT '[]',
    equipment          TEXT NOT NULL DEFAULT '[]',
    location           TEXT NOT NULL DEFAULT 'both',   -- gym, home, both
    description        TEXT NOT NULL DEFAULT '',
    hidden             INTEGER NOT NULL DEFAULT 0,
    created_at         TEXT NOT NULL,
    updated_at         TEXT NOT NULL,
    deleted_at         TEXT
);

-- The schedule repeats every cycle_weeks; the program lasts `weeks`.
CREATE TABLE programs (
    id           TEXT PRIMARY KEY NOT NULL,
    name         TEXT NOT NULL,
    note         TEXT NOT NULL DEFAULT '',
    weeks        INTEGER NOT NULL,
    cycle_weeks  INTEGER NOT NULL DEFAULT 1,
    sort_order   REAL NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL,
    deleted_at   TEXT
);

-- program_id NULL is a template of its own.
CREATE TABLE workout_templates (
    id          TEXT PRIMARY KEY NOT NULL,
    program_id  TEXT REFERENCES programs(id),
    name        TEXT NOT NULL,
    note        TEXT NOT NULL DEFAULT '',
    sort_order  REAL NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);

-- Planned values of an exercise. Weight in kg, distance in meters, rest in seconds.
CREATE TABLE template_exercises (
    id           TEXT PRIMARY KEY NOT NULL,
    template_id  TEXT NOT NULL REFERENCES workout_templates(id),
    exercise_id  TEXT NOT NULL,
    sort_order   REAL NOT NULL DEFAULT 0,
    sets         INTEGER NOT NULL DEFAULT 1,
    reps         INTEGER,
    weight       REAL,
    band         TEXT, -- light, medium, heavy, extraHeavy
    seconds      INTEGER,
    distance     REAL,
    rest         INTEGER,
    note         TEXT NOT NULL DEFAULT '',
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL,
    deleted_at   TEXT
);
CREATE INDEX template_exercises_template ON template_exercises(template_id);

-- week counts from 1 inside the cycle, weekday is ISO (1 = Monday).
CREATE TABLE program_days (
    id           TEXT PRIMARY KEY NOT NULL,
    program_id   TEXT NOT NULL REFERENCES programs(id),
    template_id  TEXT NOT NULL REFERENCES workout_templates(id),
    week         INTEGER NOT NULL DEFAULT 1,
    weekday      INTEGER NOT NULL,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL,
    deleted_at   TEXT
);
CREATE INDEX program_days_program ON program_days(program_id);

-- Makes an event a workout. Date, time, title and reminders are those of the event, which never repeats:
-- a program and a repeated workout create one event per workout.
CREATE TABLE planned_workouts (
    id           TEXT PRIMARY KEY NOT NULL,
    event_id     TEXT NOT NULL REFERENCES events(id),
    template_id  TEXT REFERENCES workout_templates(id),
    program_id   TEXT REFERENCES programs(id),
    series_id    TEXT, -- shared by workouts that were planned together
    location     TEXT NOT NULL DEFAULT 'gym', -- gym, home
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL,
    deleted_at   TEXT
);
CREATE UNIQUE INDEX planned_workouts_event ON planned_workouts(event_id);

-- What was really done. planned_id is NULL for a workout without a plan.
CREATE TABLE workout_sessions (
    id               TEXT PRIMARY KEY NOT NULL,
    planned_id       TEXT REFERENCES planned_workouts(id),
    title            TEXT NOT NULL,
    date             TEXT NOT NULL, -- local date
    location         TEXT NOT NULL DEFAULT 'gym',
    minutes          INTEGER,
    note             TEXT NOT NULL DEFAULT '',
    calories_burned  INTEGER,
    calories_source  TEXT, -- manual, estimated
    created_at       TEXT NOT NULL,
    updated_at       TEXT NOT NULL,
    deleted_at       TEXT
);
CREATE INDEX workout_sessions_date ON workout_sessions(date);
CREATE INDEX workout_sessions_planned ON workout_sessions(planned_id);

CREATE TABLE session_exercises (
    id           TEXT PRIMARY KEY NOT NULL,
    session_id   TEXT NOT NULL REFERENCES workout_sessions(id),
    exercise_id  TEXT NOT NULL,
    sort_order   REAL NOT NULL DEFAULT 0,
    note         TEXT NOT NULL DEFAULT '',
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL,
    deleted_at   TEXT
);
CREATE INDEX session_exercises_session ON session_exercises(session_id);
CREATE INDEX session_exercises_exercise ON session_exercises(exercise_id);

-- planned_* keep the plan as it was, later changes of the template do not touch them.
CREATE TABLE set_entries (
    id                   TEXT PRIMARY KEY NOT NULL,
    session_exercise_id  TEXT NOT NULL REFERENCES session_exercises(id),
    sort_order           REAL NOT NULL DEFAULT 0,
    done                 INTEGER NOT NULL DEFAULT 0,
    reps                 INTEGER,
    weight               REAL,
    band                 TEXT,
    seconds              INTEGER,
    distance             REAL,
    planned_reps         INTEGER,
    planned_weight       REAL,
    planned_seconds      INTEGER,
    planned_distance     REAL,
    created_at           TEXT NOT NULL,
    updated_at           TEXT NOT NULL,
    deleted_at           TEXT
);
CREATE INDEX set_entries_exercise ON set_entries(session_exercise_id);

-- Measurements the user added to the built-in ones.
CREATE TABLE measurement_types (
    id          TEXT PRIMARY KEY NOT NULL,
    name        TEXT NOT NULL,
    sort_order  REAL NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);

-- type is weight, neck, chest, waist, hips, biceps, thigh, calf or an id from measurement_types.
-- Weight in kg, everything else in cm. One value per type and local date.
CREATE TABLE body_measurements (
    id          TEXT PRIMARY KEY NOT NULL,
    type        TEXT NOT NULL,
    date        TEXT NOT NULL,
    value       REAL NOT NULL,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);
CREATE UNIQUE INDEX body_measurements_day ON body_measurements(type, date);

-- The picture is kept with the attached files, as attachments/<id>/<name> next to the database.
CREATE TABLE progress_photos (
    id          TEXT PRIMARY KEY NOT NULL,
    date        TEXT NOT NULL,
    name        TEXT NOT NULL,
    size        INTEGER NOT NULL,
    note        TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);
