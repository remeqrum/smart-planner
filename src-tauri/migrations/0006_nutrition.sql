-- Food, water, burned calories and targets.

-- The built-in foods are a part of the app (src/data/foodLibrary.txt) and have fixed ids. A row with
-- such an id changes the food: an empty name only hides it, a name replaces it as a whole.
-- That is why food ids in other tables are not foreign keys.
-- Values are per 100 g or 100 ml. NULL means that the value is not known.
CREATE TABLE foods (
    id          TEXT PRIMARY KEY NOT NULL,
    name        TEXT NOT NULL DEFAULT '',
    food_group  TEXT NOT NULL DEFAULT 'other',
    unit        TEXT NOT NULL DEFAULT 'g', -- g, ml
    calories    REAL NOT NULL DEFAULT 0,
    protein     REAL,
    fat         REAL,
    carbs       REAL,
    fiber       REAL,
    sugar       REAL,
    salt        REAL,
    hidden      INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);

-- Portions the user added, also to built-in foods. The built-in ones have their own in the library.
CREATE TABLE food_portions (
    id          TEXT PRIMARY KEY NOT NULL,
    food_id     TEXT NOT NULL,
    name        TEXT NOT NULL,
    amount      REAL NOT NULL, -- g or ml
    sort_order  REAL NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);
CREATE INDEX food_portions_food ON food_portions(food_id);

CREATE TABLE recipes (
    id             TEXT PRIMARY KEY NOT NULL,
    name           TEXT NOT NULL,
    note           TEXT NOT NULL DEFAULT '',
    servings       REAL NOT NULL DEFAULT 1,
    cooked_weight  REAL, -- g, NULL when it was not weighed: the sum of the ingredients
    created_at     TEXT NOT NULL,
    updated_at     TEXT NOT NULL,
    deleted_at     TEXT
);

CREATE TABLE recipe_ingredients (
    id          TEXT PRIMARY KEY NOT NULL,
    recipe_id   TEXT NOT NULL REFERENCES recipes(id),
    food_id     TEXT NOT NULL,
    amount      REAL NOT NULL, -- g or ml
    sort_order  REAL NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);
CREATE INDEX recipe_ingredients_recipe ON recipe_ingredients(recipe_id);

-- What was eaten. The name and the values are copies made when it was logged: later changes of the food
-- or the recipe do not touch them. An entry belongs to a calendar day whatever the time zone is later,
-- so the date and the time are local, like the dates of habits and measurements.
CREATE TABLE food_entries (
    id              TEXT PRIMARY KEY NOT NULL,
    date            TEXT NOT NULL,
    time            TEXT NOT NULL,
    kind            TEXT NOT NULL,  -- food, recipe, quick
    source_id       TEXT,           -- food or recipe, NULL for quick entries
    name            TEXT NOT NULL,
    amount          REAL,           -- g or ml, NULL for quick entries
    unit            TEXT NOT NULL DEFAULT 'g',
    portion_name    TEXT NOT NULL DEFAULT '',
    portion_amount  REAL,           -- g or ml in one portion, NULL when it was entered in g or ml
    calories        REAL NOT NULL,
    protein         REAL,
    fat             REAL,
    carbs           REAL,
    fiber           REAL,
    sugar           REAL,
    salt            REAL,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL,
    deleted_at      TEXT
);
CREATE INDEX food_entries_date ON food_entries(date);

CREATE TABLE water_entries (
    id          TEXT PRIMARY KEY NOT NULL,
    date        TEXT NOT NULL,
    time        TEXT NOT NULL,
    amount      REAL NOT NULL, -- ml
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);
CREATE INDEX water_entries_date ON water_entries(date);

-- Activities the user added. The built-in ones are in src/lib/activities.ts.
CREATE TABLE activity_types (
    id          TEXT PRIMARY KEY NOT NULL,
    name        TEXT NOT NULL,
    met         REAL NOT NULL,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);

-- Activity besides workouts: walking, gardening and so on.
CREATE TABLE activity_entries (
    id          TEXT PRIMARY KEY NOT NULL,
    date        TEXT NOT NULL,
    time        TEXT NOT NULL,
    type_id     TEXT NOT NULL, -- key of a built-in activity or id of an activity type
    minutes     REAL,
    calories    REAL NOT NULL,
    note        TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);
CREATE INDEX activity_entries_date ON activity_entries(date);

-- One row. The weight comes from the body measurements.
CREATE TABLE nutrition_profile (
    id             TEXT PRIMARY KEY NOT NULL,
    sex            TEXT NOT NULL,  -- male, female
    birth_date     TEXT NOT NULL,
    height         REAL NOT NULL,  -- cm
    activity       TEXT NOT NULL,  -- sitting, light, standing, physical
    goal           TEXT NOT NULL,  -- lose, maintain, gain
    pace           REAL NOT NULL DEFAULT 0, -- kg a week, not negative
    declined_date  TEXT,           -- when the last suggested target was declined
    created_at     TEXT NOT NULL,
    updated_at     TEXT NOT NULL,
    deleted_at     TEXT
);

-- Daily targets with their history: each is valid from its date until the next one.
CREATE TABLE nutrition_targets (
    id          TEXT PRIMARY KEY NOT NULL,
    start_date  TEXT NOT NULL UNIQUE,
    calories    REAL NOT NULL, -- without what is burned by workouts and activities
    protein     REAL,
    fat         REAL,
    carbs       REAL,
    fiber       REAL,
    sugar       REAL,
    salt        REAL,
    water       REAL,          -- ml
    source      TEXT NOT NULL, -- profile, manual, adaptive
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
);
