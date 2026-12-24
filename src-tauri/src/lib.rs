mod attachments;
mod auto_backup;
mod background;
mod export;
mod transaction;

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
        Migration {
            version: 4,
            description: "boards, blocks, habits",
            sql: include_str!("../migrations/0004_boards_blocks_habits.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "workouts and body",
            sql: include_str!("../migrations/0005_workouts_body.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "nutrition",
            sql: include_str!("../migrations/0006_nutrition.sql"),
            kind: MigrationKind::Up,
        },
    ]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Must be the first plugin: a second launch only shows the window of the running app.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            background::show_main_window(app);
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(
            tauri_plugin_autostart::Builder::new()
                .args([background::MINIMIZED_ARG])
                .build(),
        )
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(DB_URL, migrations())
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            attachments::open_attachment,
            attachments::read_attachment,
            attachments::save_attachment,
            auto_backup::auto_backup_status,
            auto_backup::choose_backup_folder,
            auto_backup::open_backup_folder,
            auto_backup::save_auto_backup,
            background::configure_background,
            export::export_file,
            transaction::db_transaction,
        ])
        .on_window_event(background::on_window_event)
        .setup(|app| {
            background::setup(app);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|_app, _event| {
            // Clicking the Dock icon brings a hidden window back.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = _event {
                background::show_main_window(_app);
            }
        });
}
