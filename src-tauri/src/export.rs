//! Saving exported files where the user chooses. The dialog is opened here and not by the page,
//! so the page can never write to a path of its own.

use percent_encoding::percent_decode_str;
use tauri::{
    Manager, WebviewWindow,
    ipc::{InvokeBody, Request},
};
use tauri_plugin_dialog::DialogExt;

/// Asks where to save the raw request body. Header x-name is the suggested name (percent-encoded).
/// Returns false when the user cancelled.
#[tauri::command]
pub async fn export_file(window: WebviewWindow, request: Request<'_>) -> Result<bool, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("the file must be sent as a raw body".into());
    };
    let name = request
        .headers()
        .get("x-name")
        .and_then(|v| v.to_str().ok());
    let name = percent_decode_str(name.ok_or("missing header x-name")?).decode_utf8_lossy();
    let extension = name
        .rsplit_once('.')
        .map_or("txt", |(_, ext)| ext)
        .to_owned();

    let mut dialog = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_file_name(name)
        .add_filter(extension.to_uppercase(), &[extension.as_str()]);
    // Without it the first dialog opens in the folder of the program.
    if let Ok(documents) = window.path().document_dir() {
        dialog = dialog.set_directory(documents);
    }
    let Some(path) = dialog.blocking_save_file() else {
        return Ok(false);
    };
    let path = path.into_path().map_err(|e| e.to_string())?;
    std::fs::write(path, bytes).map_err(|e| e.to_string())?;
    Ok(true)
}
