// Gloss for Mac. The reader is the same web app as everywhere else (node build.mjs mac); this is the window around it.
mod files;
mod menu;
mod native;
#[cfg(feature = "drive")]
mod drive;

use tauri::{utils::config::Color, LogicalPosition, Manager, RunEvent, TitleBarStyle, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_window_state::StateFlags;

// The same origin as the iPhone app, so the server needs no change: it already lets in this one app origin and no website.
const HOME: &str = "capacitor://localhost/";

pub fn window(app: &tauri::AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("main")
}

pub fn show(app: &tauri::AppHandle) {
    if let Some(w) = window(app) {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

/// Runs a line in the page. A page that is not up yet just misses it.
pub fn tell(app: &tauri::AppHandle, script: &str) {
    if let Some(w) = window(app) {
        let _ = w.eval(script);
    }
}

fn main() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_window_state::Builder::new().with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED | StateFlags::FULLSCREEN).build())
        .manage(files::Opened::default())
        .register_asynchronous_uri_scheme_protocol("capacitor", |context, request, responder| {
            let app = context.app_handle().clone();
            std::thread::spawn(move || responder.respond(files::serve(&app, request.uri().path())));
        });

    #[cfg(not(feature = "drive"))]
    let builder = builder.invoke_handler(tauri::generate_handler![native::native]);
    #[cfg(feature = "drive")]
    let builder = builder.manage(drive::Waiting::default()).invoke_handler(tauri::generate_handler![native::native, drive::drive_done]);

    let app = builder
        .menu(menu::build)
        .on_menu_event(menu::chosen)
        .on_window_event(|window, event| match event {
            // Closing the window keeps the app and what it is reading aloud, like other Mac apps. The dock icon brings it back.
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                tell(window.app_handle(), "window.__glossFlush?.()");
                if window.is_fullscreen().unwrap_or(false) {
                    let _ = window.set_fullscreen(false);
                } else {
                    let _ = window.hide();
                }
            }
            // In full screen the window has no buttons, so the top bar needs no room for them.
            WindowEvent::Resized(_) => {
                let full = window.is_fullscreen().unwrap_or(false);
                tell(window.app_handle(), &format!("window.__glossFullscreen?.({full})"));
            }
            _ => {}
        })
        .setup(|app| {
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::CustomProtocol(HOME.parse().unwrap()))
                .title("Gloss")
                .inner_size(1280.0, 860.0)
                .min_inner_size(720.0, 640.0)
                .center()
                .title_bar_style(TitleBarStyle::Overlay)
                .hidden_title(true)
                .traffic_light_position(LogicalPosition::new(20.0, 28.0))
                .background_color(Color(255, 255, 255, 255))
                // Dropped files go to the page, which opens books on every device the same way.
                .disable_drag_drop_handler()
                // The app never leaves its own pages. Links out open in the browser (web/mac.js).
                .on_navigation(|url| url.as_str().starts_with(HOME) || matches!(url.scheme(), "about" | "blob"))
                .build()?;
            native::start(app.handle(), &window)?;
            #[cfg(feature = "drive")]
            drive::start(app.handle().clone());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Gloss could not start");

    app.run(|app, event| match event {
        // A book opened from Finder, whether the app was running or not.
        RunEvent::Opened { urls } => files::opened(app, urls),
        RunEvent::Reopen { .. } => show(app),
        _ => {}
    });
}
