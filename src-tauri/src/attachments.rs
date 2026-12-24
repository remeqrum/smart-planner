//! Files attached to tasks. A copy is kept as attachments/<id>/<name> next to the database.

use std::{
    fs,
    path::{Path, PathBuf},
};

use percent_encoding::percent_decode_str;
use tauri::{
    AppHandle, Manager,
    ipc::{InvokeBody, Request, Response},
};
use tauri_plugin_opener::OpenerExt;

const DIR: &str = "attachments";
const MAX_NAME_CHARS: usize = 120;

/// Documents and media that open with one click. Everything else is shown in the folder,
/// so a program or a script is never started by accident.
const OPENS_DIRECTLY: &[&str] = &[
    "7z", "aac", "avi", "avif", "bmp", "csv", "doc", "docx", "epub", "flac", "gif", "gz", "heic",
    "ics", "jpeg", "jpg", "json", "log", "m4a", "md", "mkv", "mov", "mp3", "mp4", "odp", "ods",
    "odt", "ogg", "pdf", "png", "ppt", "pptx", "psd", "rar", "rtf", "tar", "tif", "tiff", "txt",
    "wav", "webm", "webp", "xls", "xlsx", "zip",
];

/// Stores the raw request body. Headers: x-id, x-name (percent-encoded). Returns the stored name.
#[tauri::command]
pub async fn save_attachment(app: AppHandle, request: Request<'_>) -> Result<String, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("the file must be sent as a raw body".into());
    };
    let header = |name: &str| {
        let value = request.headers().get(name).and_then(|v| v.to_str().ok());
        value.ok_or_else(|| format!("missing header {name}"))
    };
    let dir = attachment_dir(&app, header("x-id")?)?;
    let name = safe_name(&percent_decode_str(header("x-name")?).decode_utf8_lossy());

    // Restoring a backup can write a file that is already there: a failure must not remove it.
    let is_new = !dir.exists();
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    if let Err(err) = fs::write(dir.join(&name), bytes) {
        if is_new {
            let _ = fs::remove_dir_all(&dir);
        }
        return Err(err.to_string());
    }
    Ok(name)
}

/// Content of a stored file, or null when it is missing.
#[tauri::command]
pub async fn read_attachment(app: AppHandle, id: String, name: String) -> Result<Response, String> {
    let path = attachment_dir(&app, &id)?.join(safe_name(&name));
    if !path.is_file() {
        return Ok(Response::new("null".to_string()));
    }
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    Ok(Response::new(bytes))
}

/// Opens a stored file in its default app, or shows it in the folder.
#[tauri::command]
pub async fn open_attachment(app: AppHandle, id: String, name: String) -> Result<(), String> {
    let path = attachment_dir(&app, &id)?.join(safe_name(&name));
    if !path.is_file() {
        return Err("the file is missing".into());
    }
    let opener = app.opener();
    let result = if opens_directly(&path) {
        opener.open_path(path.to_string_lossy(), None::<&str>)
    } else {
        opener.reveal_item_in_dir(&path)
    };
    result.map_err(|e| e.to_string())
}

fn attachment_dir(app: &AppHandle, id: &str) -> Result<PathBuf, String> {
    // Ids are UUIDs. Anything else could point outside of the folder.
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_hexdigit() || c == '-') {
        return Err("invalid attachment id".into());
    }
    let base = app.path().app_config_dir().map_err(|e| e.to_string())?;
    Ok(base.join(DIR).join(id))
}

fn opens_directly(path: &Path) -> bool {
    path.extension()
        .is_some_and(|ext| OPENS_DIRECTLY.contains(&ext.to_string_lossy().to_lowercase().as_str()))
}

/// A file name that is valid on Windows, macOS and Linux and has no path in it.
fn safe_name(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            c if c.is_control() => '_',
            c => c,
        })
        .collect();
    let cleaned = cleaned.trim().trim_end_matches(['.', ' ']);
    if cleaned.is_empty() {
        return "file".into();
    }

    let (stem, ext) = match cleaned.rsplit_once('.') {
        Some((stem, ext)) if !stem.is_empty() && ext.chars().count() <= 16 => (stem, Some(ext)),
        _ => (cleaned, None),
    };
    let mut stem: String = stem.chars().take(MAX_NAME_CHARS).collect();
    if is_reserved(&stem) {
        stem.insert(0, '_');
    }
    match ext {
        Some(ext) => format!("{stem}.{ext}"),
        None => stem.trim_end().to_string(),
    }
}

/// Device names that Windows does not allow as file names, with any extension.
fn is_reserved(stem: &str) -> bool {
    let first = stem.split('.').next().unwrap_or(stem).trim_end();
    let upper = first.to_ascii_uppercase();
    matches!(upper.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (upper.len() == 4
            && (upper.starts_with("COM") || upper.starts_with("LPT"))
            && upper.ends_with(|c: char| c.is_ascii_digit()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_normal_names() {
        assert_eq!(safe_name("Отчёт за 2026.pdf"), "Отчёт за 2026.pdf");
        assert_eq!(safe_name(".env"), ".env");
        assert_eq!(safe_name("archive.tar.gz"), "archive.tar.gz");
    }

    #[test]
    fn removes_paths_and_bad_characters() {
        assert_eq!(safe_name("..\\..\\a.txt"), ".._.._a.txt");
        assert_eq!(safe_name("a/b:c?.txt"), "a_b_c_.txt");
        assert_eq!(safe_name(".."), "file");
        assert_eq!(safe_name(" name. . "), "name");
        assert_eq!(safe_name(""), "file");
    }

    #[test]
    fn avoids_device_names() {
        assert_eq!(safe_name("con"), "_con");
        assert_eq!(safe_name("NUL.txt"), "_NUL.txt");
        assert_eq!(safe_name("com1.log"), "_com1.log");
        assert_eq!(safe_name("common.log"), "common.log");
    }

    #[test]
    fn shortens_long_names_and_is_stable() {
        let name = safe_name(&format!("{}.docx", "я".repeat(300)));
        assert_eq!(name.chars().count(), MAX_NAME_CHARS + 5);
        assert!(name.ends_with(".docx"));
        for name in [
            name.as_str(),
            "con",
            "a. .txt",
            " x ",
            "a..",
            &"b".repeat(300),
        ] {
            assert_eq!(safe_name(&safe_name(name)), safe_name(name));
        }
    }

    #[test]
    fn opens_only_documents_and_media() {
        assert!(opens_directly(Path::new("photo.PNG")));
        for name in [
            "setup.exe",
            "a.pdf.scr",
            "macro.docm",
            "script.py",
            "noextension",
        ] {
            assert!(!opens_directly(Path::new(name)), "{name}");
        }
    }
}
