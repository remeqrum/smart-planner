//! Automatic copies of the data, one file per day. The folder is chosen and remembered here and not
//! by the page, so the page can never write to a path of its own.

use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
};

use serde::Serialize;
use tauri::{
    AppHandle, Manager, WebviewWindow,
    ipc::{InvokeBody, Request},
};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

/// The chosen folder, next to the database. Not a setting in the database: that one moves to other
/// computers with a copy, where the folder may not exist.
const FOLDER_FILE: &str = "backup-folder.txt";
const DEFAULT_FOLDER: &str = "Smart Planner";
/// Copies saved by hand have other names, so they are never removed.
const PREFIX: &str = "smart-planner-auto-";
const EXTENSION: &str = ".json";

/// The last copies that are always kept, one per day.
const KEEP_LAST: usize = 7;
/// Months that keep their first copy.
const KEEP_MONTHS: usize = 6;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    folder: String,
    /// Dates of the copies, the newest first.
    dates: Vec<String>,
}

#[tauri::command]
pub async fn auto_backup_status(app: AppHandle) -> Result<Status, String> {
    let folder = folder(&app)?;
    Ok(Status {
        dates: dates_in(&folder),
        folder: folder.to_string_lossy().into_owned(),
    })
}

/// Stores the raw request body as the copy of a day (header x-date) and removes the old copies.
#[tauri::command]
pub async fn save_auto_backup(app: AppHandle, request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("the copy must be sent as a raw body".into());
    };
    let date = request
        .headers()
        .get("x-date")
        .and_then(|v| v.to_str().ok());
    let date = date.ok_or("missing header x-date")?;
    store(&folder(&app)?, date, bytes)
}

/// Lets the user choose another folder. Returns false when they cancel.
#[tauri::command]
pub async fn choose_backup_folder(window: WebviewWindow) -> Result<bool, String> {
    let app = window.app_handle();
    let mut dialog = window.dialog().file().set_parent(&window);
    if let Some(current) = folder(app).ok().filter(|f| f.is_dir()) {
        dialog = dialog.set_directory(current);
    }
    let Some(path) = dialog.blocking_pick_folder() else {
        return Ok(false);
    };
    let path = path.into_path().map_err(|e| e.to_string())?;
    let path = path.to_str().ok_or("the folder name is not valid text")?;
    fs::write(folder_file(app)?, path).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub async fn open_backup_folder(app: AppHandle) -> Result<(), String> {
    let folder = folder(&app)?;
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    app.opener()
        .open_path(folder.to_string_lossy(), None::<&str>)
        .map_err(|e| e.to_string())
}

fn folder_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    Ok(dir.join(FOLDER_FILE))
}

fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    if let Ok(chosen) = fs::read_to_string(folder_file(app)?)
        && !chosen.trim().is_empty()
    {
        return Ok(PathBuf::from(chosen.trim()));
    }
    // A development build must not mix its copies with the real ones.
    if cfg!(debug_assertions) {
        let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
        return Ok(dir.join("backups"));
    }
    // Not next to the database: uninstalling the app can remove that folder.
    let documents = app.path().document_dir().map_err(|e| e.to_string())?;
    Ok(documents.join(DEFAULT_FOLDER))
}

fn store(folder: &Path, date: &str, bytes: &[u8]) -> Result<(), String> {
    if !is_date(date) {
        return Err("invalid date".into());
    }
    fs::create_dir_all(folder).map_err(|e| e.to_string())?;
    let path = copy_path(folder, date);
    // A copy that was cut off half way must not look like a good one.
    let unfinished = path.with_extension("tmp");
    if let Err(err) = fs::write(&unfinished, bytes).and_then(|()| fs::rename(&unfinished, &path)) {
        let _ = fs::remove_file(&unfinished);
        return Err(err.to_string());
    }
    for old in outdated(&dates_in(folder)) {
        // The new copy is safe. An old one that cannot be removed now is tried again tomorrow.
        let _ = fs::remove_file(copy_path(folder, &old));
    }
    Ok(())
}

fn copy_path(folder: &Path, date: &str) -> PathBuf {
    folder.join(format!("{PREFIX}{date}{EXTENSION}"))
}

fn dates_in(folder: &Path) -> Vec<String> {
    let Ok(entries) = fs::read_dir(folder) else {
        return Vec::new();
    };
    let mut dates: Vec<String> = entries
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name().into_string().ok()?;
            let date = name.strip_prefix(PREFIX)?.strip_suffix(EXTENSION)?;
            is_date(date).then(|| date.to_owned())
        })
        .collect();
    dates.sort_unstable_by(|a, b| b.cmp(a));
    dates
}

/// YYYY-MM-DD, nothing that could lead out of the folder.
fn is_date(text: &str) -> bool {
    text.len() == 10
        && text.bytes().enumerate().all(|(i, b)| match i {
            4 | 7 => b == b'-',
            _ => b.is_ascii_digit(),
        })
}

/// Copies to remove. `dates` start with the newest. The first copy of a month stays the first one
/// when others are removed, so the result does not depend on how often this runs.
fn outdated(dates: &[String]) -> Vec<String> {
    let mut first_of_month: HashMap<&str, &str> = HashMap::new();
    for date in dates {
        first_of_month.insert(&date[..7], date);
    }
    let mut monthly: Vec<&str> = first_of_month.into_values().collect();
    monthly.sort_unstable_by(|a, b| b.cmp(a));
    monthly.truncate(KEEP_MONTHS);
    dates
        .iter()
        .skip(KEEP_LAST)
        .filter(|date| !monthly.contains(&date.as_str()))
        .cloned()
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("smart-planner-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn keeps_the_last_week_and_the_first_copy_of_each_month() {
        let folder = temp_folder("rotation");
        for month in 1..=9 {
            for day in 3..=28 {
                store(&folder, &format!("2026-{month:02}-{day:02}"), b"{}").unwrap();
            }
        }
        let expected = [
            "2026-09-28",
            "2026-09-27",
            "2026-09-26",
            "2026-09-25",
            "2026-09-24",
            "2026-09-23",
            "2026-09-22",
            "2026-09-03",
            "2026-08-03",
            "2026-07-03",
            "2026-06-03",
            "2026-05-03",
            "2026-04-03",
        ];
        assert_eq!(dates_in(&folder), expected);
        fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn leaves_other_files_alone() {
        let folder = temp_folder("others");
        fs::create_dir_all(&folder).unwrap();
        let others = [
            "smart-planner-backup-2020-01-01.json",
            "smart-planner-auto-2020-01-01 (1).json",
            "photo.png",
        ];
        for name in others {
            fs::write(folder.join(name), "mine").unwrap();
        }
        for day in 10..=28 {
            store(&folder, &format!("2026-02-{day}"), b"{}").unwrap();
        }
        assert_eq!(dates_in(&folder).len(), KEEP_LAST + 1);
        assert!(others.iter().all(|name| folder.join(name).is_file()));
        fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn refuses_a_date_that_is_a_path() {
        let folder = temp_folder("dates");
        for date in ["", "../../evil", "2026-1-1", "2026-01-0/", "2026-01-011"] {
            assert!(store(&folder, date, b"{}").is_err(), "{date}");
        }
        assert!(!folder.exists());
    }
}
