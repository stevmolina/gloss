// The one command the page has. "Shell" is the window itself; every other name is a Swift plugin (mac/swift/Bridge.swift).
use std::{collections::HashMap, ffi::{c_char, c_void, CStr, CString}, sync::{atomic::{AtomicU64, Ordering}, Mutex, OnceLock}};
use serde_json::{json, Value};
use tauri::{AppHandle, WebviewWindow};
use tokio::sync::oneshot;

extern "C" {
    fn gloss_init(reply: extern "C" fn(u64, *const c_char), view: *mut c_void);
    fn gloss_call(id: u64, plugin: *const c_char, method: *const c_char, options: *const c_char);
}

static APP: OnceLock<AppHandle> = OnceLock::new();
static NEXT: AtomicU64 = AtomicU64::new(1);
static PENDING: OnceLock<Mutex<HashMap<u64, oneshot::Sender<Value>>>> = OnceLock::new();

fn pending() -> &'static Mutex<HashMap<u64, oneshot::Sender<Value>>> {
    PENDING.get_or_init(Default::default)
}

// Answers and events from Swift. Nothing here is written to a log: a token can be in it.
extern "C" fn reply(id: u64, text: *const c_char) {
    let value: Value = serde_json::from_slice(unsafe { CStr::from_ptr(text) }.to_bytes()).unwrap_or(Value::Null);
    if id == 0 {
        if let Some(app) = APP.get() {
            crate::tell(app, &format!("window.__glossEvent?.({}, {}, {})", value["plugin"], value["event"], value["data"]));
        }
    } else if let Some(waiting) = pending().lock().unwrap().remove(&id) {
        let _ = waiting.send(value);
    }
}

pub fn start(app: &AppHandle, window: &WebviewWindow) -> tauri::Result<()> {
    let _ = APP.set(app.clone());
    window.with_webview(|view| unsafe { gloss_init(reply, view.inner()) })
}

fn shell(app: &AppHandle, window: &WebviewWindow, method: &str, options: &Value) -> Result<Value, Value> {
    let done = |r: tauri::Result<()>| r.map(|_| json!({})).map_err(|e| json!({"message": e.to_string(), "code": "failed"}));
    match method {
        "drag" => done(window.start_dragging()),
        "zoom" => done(if window.is_maximized().unwrap_or(false) { window.unmaximize() } else { window.maximize() }),
        "fullscreen" => Ok(json!({"on": window.is_fullscreen().unwrap_or(false)})),
        "arrivals" => { crate::files::listen(app); Ok(json!({})) }
        "done" => { crate::files::done(app, options["url"].as_str().unwrap_or("")); Ok(json!({})) }
        // The page has saved what it had.
        "quit" => { app.exit(0); Ok(json!({})) }
        _ => Err(json!({"message": "no such method", "code": "unavailable"})),
    }
}

#[tauri::command]
pub async fn native(app: AppHandle, window: WebviewWindow, plugin: String, method: String, options: Value) -> Result<Value, Value> {
    if plugin == "Shell" {
        return shell(&app, &window, &method, &options);
    }
    let broken = || json!({"message": "that didn’t work", "code": "failed"});
    let text = |s: &str| CString::new(s).map_err(|_| broken());
    let (plugin, method, options) = (text(&plugin)?, text(&method)?, text(&options.to_string())?);
    let id = NEXT.fetch_add(1, Ordering::Relaxed);
    let (send, receive) = oneshot::channel();
    pending().lock().unwrap().insert(id, send);
    unsafe { gloss_call(id, plugin.as_ptr(), method.as_ptr(), options.as_ptr()) };
    let value = receive.await.map_err(|_| broken())?;
    match value.get("err") {
        Some(error) => Err(error.clone()),
        None => Ok(value["ok"].clone()),
    }
}
