use tauri_plugin_sql::{Migration, MigrationKind};

/// SQLite file name. The SQL plugin resolves it inside the app config dir
/// (%APPDATA%\dev.smartplanner.desktop on Windows).
const DB_URL: &str = "sqlite:smart-planner.db";

/// Schema migrations. Append new entries, never edit applied ones.
fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "init",
            sql: include_str!("../migrations/0001_init.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "planner",
            sql: include_str!("../migrations/0002_planner.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "full calendar",
            sql: include_str!("../migrations/0003_full_calendar.sql"),
            kind: MigrationKind::Up,
        },
    ]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(DB_URL, migrations())
                .build(),
        )
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
