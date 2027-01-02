// Serves the app's own files to its window, and holds the books that Finder asked it to open.
use std::{collections::HashMap, fs, path::PathBuf, sync::Mutex};
use percent_encoding::{percent_decode_str, utf8_percent_encode, NON_ALPHANUMERIC};
use tauri::{http::Response, AppHandle, Manager, Url};

#[derive(Default)]
pub struct Opened(Mutex<State>);

#[derive(Default)]
struct State {
    next: u64,
    // Only these files can be read through the app, and only until the page has taken them.
    held: HashMap<u64, PathBuf>,
    // Addresses the page has not been told yet, because it was not listening.
    waiting: Vec<String>,
    listening: bool,
}

fn kind(path: &str) -> &'static str {
    match path.rsplit('.').next().unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "wasm" => "application/wasm",
        "woff2" => "font/woff2",
        "png" => "image/png",
        "svg" => "image/svg+xml",
        "epub" => "application/epub+zip",
        "pdf" => "application/pdf",
        _ => "application/octet-stream",
    }
}

fn answer(status: u16, kind: &str, body: Vec<u8>) -> Response<Vec<u8>> {
    Response::builder().status(status).header("content-type", kind).header("content-length", body.len()).header("cache-control", "no-store").header("x-content-type-options", "nosniff").body(body).unwrap()
}

pub fn serve(app: &AppHandle, path: &str) -> Response<Vec<u8>> {
    let path = percent_decode_str(path).decode_utf8_lossy().into_owned();
    let missing = || answer(404, "text/plain", b"Not found".to_vec());
    let file = if let Some(rest) = path.strip_prefix("/__opened__/") {
        let id = rest.split('/').next().and_then(|n| n.parse::<u64>().ok());
        id.and_then(|id| app.state::<Opened>().0.lock().unwrap().held.get(&id).cloned())
    } else {
        let name = if path == "/" { "index.html" } else { path.trim_start_matches('/') };
        // Nothing outside the app's own folder.
        if name.split('/').any(|part| part.is_empty() || part == "." || part == "..") { return missing(); }
        app.path().resource_dir().ok().map(|dir| dir.join("web").join(name))
    };
    match file.and_then(|f| fs::read(f).ok()) {
        Some(body) => answer(200, kind(&path), body),
        None => missing(),
    }
}

pub fn opened(app: &AppHandle, urls: Vec<Url>) {
    {
        let opened = app.state::<Opened>();
        let mut state = opened.0.lock().unwrap();
        for path in urls.iter().filter_map(|u| u.to_file_path().ok()) {
            let lower = path.to_string_lossy().to_lowercase();
            if !(lower.ends_with(".epub") || lower.ends_with(".pdf")) { continue; }
            let Some(name) = path.file_name().map(|n| n.to_string_lossy().into_owned()) else { continue };
            state.next += 1;
            let id = state.next;
            state.held.insert(id, path);
            state.waiting.push(format!("opened:/{id}/{}", utf8_percent_encode(&name, NON_ALPHANUMERIC)));
        }
    }
    crate::show(app);
    send(app);
}

/// The page is ready to be told. A cold start loses nothing this way.
pub fn listen(app: &AppHandle) {
    app.state::<Opened>().0.lock().unwrap().listening = true;
    send(app);
}

fn send(app: &AppHandle) {
    let waiting = {
        let opened = app.state::<Opened>();
        let mut state = opened.0.lock().unwrap();
        if !state.listening { return; }
        std::mem::take(&mut state.waiting)
    };
    for url in waiting {
        crate::tell(app, &format!("window.__glossEvent?.('Gloss', 'open', {})", serde_json::json!({"url": url})));
    }
}

pub fn done(app: &AppHandle, url: &str) {
    if let Some(id) = url.strip_prefix("opened:/").and_then(|r| r.split('/').next()).and_then(|n| n.parse().ok()) {
        app.state::<Opened>().0.lock().unwrap().held.remove(&id);
    }
}
