// Only in the build the checks drive (`--features drive`), never in a release: a port on this computer that runs a line of
// script in the page and answers with what it gave. The clicks, drags and keys of the checks are real ones, sent by
// test/mac/input.swift; this only looks at the page, and sets it up.
use std::{collections::HashMap, io::{BufRead, BufReader, Read, Write}, net::TcpListener, sync::{mpsc, Mutex}, time::Duration};
use tauri::{AppHandle, Manager, State};

#[derive(Default)]
pub struct Waiting(Mutex<(u64, HashMap<u64, mpsc::Sender<String>>)>);

#[tauri::command]
pub fn drive_done(waiting: State<'_, Waiting>, id: u64, value: String) {
    if let Some(send) = waiting.0.lock().unwrap().1.remove(&id) {
        let _ = send.send(value);
    }
}

pub fn start(app: AppHandle) {
    let Ok(server) = TcpListener::bind("127.0.0.1:19777") else { return };
    std::thread::spawn(move || {
        for stream in server.incoming().flatten() {
            let app = app.clone();
            std::thread::spawn(move || {
                let mut reader = BufReader::new(stream);
                let mut length = 0;
                loop {
                    let mut line = String::new();
                    if reader.read_line(&mut line).unwrap_or(0) == 0 || line == "\r\n" { break; }
                    if let Some(n) = line.to_ascii_lowercase().strip_prefix("content-length:") { length = n.trim().parse().unwrap_or(0); }
                }
                let mut body = vec![0; length];
                if reader.read_exact(&mut body).is_err() { return; }
                let script = String::from_utf8_lossy(&body);
                let (send, receive) = mpsc::channel();
                let id = {
                    let waiting = app.state::<Waiting>();
                    let mut w = waiting.0.lock().unwrap();
                    w.0 += 1;
                    let id = w.0;
                    w.1.insert(id, send);
                    id
                };
                crate::tell(&app, &format!("(async () => {{ let out; try {{ out = {{value: await (async () => {{ {script}\n }})()}}; }} catch (e) {{ out = {{error: String(e && e.stack || e)}}; }} window.__TAURI_INTERNALS__.invoke('drive_done', {{id: {id}, value: JSON.stringify(out)}}); }})()"));
                let answer = receive.recv_timeout(Duration::from_secs(60)).unwrap_or_else(|_| "{\"error\":\"no answer from the page\"}".into());
                let _ = write!(reader.into_inner(), "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{answer}", answer.len());
            });
        }
    });
}
