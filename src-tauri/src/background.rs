//! Keeps the app running in the tray so reminders arrive while the window is closed.

use std::{
    sync::atomic::{AtomicBool, Ordering},
    thread,
    time::Duration,
};

use tauri::{
    App, AppHandle, Emitter, Manager, State, Window, WindowEvent, Wry,
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};

/// Passed by the autostart entry: start in the tray without showing the window.
pub const MINIMIZED_ARG: &str = "--minimized";

/// How often the UI checks reminders. Timers of a hidden webview are throttled, so ticks come from here.
const TICK: Duration = Duration::from_secs(15);

const MAIN_WINDOW: &str = "main";

struct Tray {
    open: MenuItem<Wry>,
    quit: MenuItem<Wry>,
}

pub struct CloseToTray(AtomicBool);

/// Called by the UI on start and whenever the language or the setting changes.
#[tauri::command]
pub fn configure_background(
    app: AppHandle,
    close_to_tray: State<'_, CloseToTray>,
    enabled: bool,
    open_label: String,
    quit_label: String,
) -> Result<(), String> {
    close_to_tray.0.store(enabled, Ordering::Relaxed);
    if let Some(tray) = app.try_state::<Tray>() {
        tray.open.set_text(open_label).map_err(|e| e.to_string())?;
        tray.quit.set_text(quit_label).map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn setup(app: &App) {
    app.manage(CloseToTray(AtomicBool::new(true)));

    // Some Linux desktops have no tray. The app then simply quits when its window is closed.
    let has_tray = match build_tray(app) {
        Ok(tray) => app.manage(tray),
        Err(err) => {
            eprintln!("tray is not available: {err}");
            false
        }
    };

    if !has_tray || !std::env::args().any(|arg| arg == MINIMIZED_ARG) {
        show_main_window(app.handle());
    }

    let handle = app.handle().clone();
    thread::spawn(move || {
        loop {
            thread::sleep(TICK);
            let _ = handle.emit("reminder-tick", ());
        }
    });
}

fn build_tray(app: &App) -> tauri::Result<Tray> {
    let open = MenuItem::with_id(app, "open", "Open", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit])?;

    let mut builder = TrayIconBuilder::new()
        .tooltip(&app.package_info().name)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show_main_window(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(Tray { open, quit })
}

/// Hides the window instead of closing it, if the user keeps the app in the tray.
pub fn on_window_event(window: &Window, event: &WindowEvent) {
    let WindowEvent::CloseRequested { api, .. } = event else {
        return;
    };
    let app = window.app_handle();
    let enabled = app
        .try_state::<CloseToTray>()
        .is_some_and(|c| c.0.load(Ordering::Relaxed));
    if enabled && app.try_state::<Tray>().is_some() && window.hide().is_ok() {
        api.prevent_close();
        let _ = app.emit("hidden-to-tray", ());
    }
}
