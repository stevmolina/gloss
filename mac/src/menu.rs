// The menu bar. What concerns the book goes to the page (web/mac.js), which does it as if it had been clicked there.
use tauri::{menu::{AboutMetadata, Menu, MenuEvent, MenuItem, PredefinedMenuItem as Std, Submenu}, AppHandle, Wry};

pub fn build(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let item = |id: &str, name: &str, key: Option<&str>| MenuItem::with_id(app, id, name, true, key);
    let line = || Std::separator(app);
    let about = AboutMetadata {
        name: Some("Gloss".into()),
        version: Some(app.package_info().version.to_string()),
        short_version: Some(String::new()),
        comments: Some("An ebook reader that helps you understand any book.".into()),
        copyright: Some("Open source, MIT license".into()),
        website: Some("https://github.com/stevmolina/gloss".into()),
        icon: app.default_window_icon().cloned(),
        ..Default::default()
    };
    let gloss = Submenu::with_items(app, "Gloss", true, &[
        &Std::about(app, Some("About Gloss"), Some(about))?, &line()?,
        &Std::services(app, None)?, &line()?,
        &Std::hide(app, None)?, &Std::hide_others(app, None)?, &Std::show_all(app, None)?, &line()?,
        &item("quit", "Quit Gloss", Some("Cmd+Q"))?,
    ])?;
    let file = Submenu::with_items(app, "File", true, &[
        &item("add", "Add a Book…", Some("Cmd+O"))?, &line()?,
        &Std::close_window(app, Some("Close Window"))?,
    ])?;
    let edit = Submenu::with_items(app, "Edit", true, &[
        &Std::undo(app, None)?, &Std::redo(app, None)?, &line()?,
        &Std::cut(app, None)?, &Std::copy(app, None)?, &Std::paste(app, None)?, &Std::select_all(app, None)?, &line()?,
        &item("find", "Find in Book", Some("Cmd+F"))?,
    ])?;
    let view = Submenu::with_items(app, "View", true, &[
        &item("larger", "Larger Text", Some("Cmd+="))?,
        &item("smaller", "Smaller Text", Some("Cmd+-"))?,
        &item("actual", "Default Text Size", Some("Cmd+0"))?, &line()?,
        &Std::fullscreen(app, None)?,
    ])?;
    let window = Submenu::with_items(app, "Window", true, &[
        &Std::minimize(app, None)?, &Std::maximize(app, None)?, &line()?,
        &item("show", "Gloss", Some("Cmd+1"))?,
    ])?;
    let help = Submenu::with_items(app, "Help", true, &[&item("help", "Gloss Help", None)?, &item("privacy", "Privacy", None)?])?;
    let menu = Menu::with_items(app, &[&gloss, &file, &edit, &view, &window, &help])?;
    window.set_as_windows_menu_for_nsapp()?;
    help.set_as_help_menu_for_nsapp()?;
    Ok(menu)
}

pub fn chosen(app: &AppHandle, event: MenuEvent) {
    let id = event.id().as_ref().to_string();
    match id.as_str() {
        "show" => crate::show(app),
        "quit" => {
            // The page saves the place first. If it can't answer, leave anyway.
            crate::tell(app, "window.__glossQuit?.()");
            let app = app.clone();
            std::thread::spawn(move || { std::thread::sleep(std::time::Duration::from_millis(1500)); app.exit(0); });
        }
        "add" | "find" | "larger" | "smaller" | "actual" | "help" | "privacy" => {
            crate::show(app);
            crate::tell(app, &format!("window.__glossMenu?.('{id}')"));
        }
        _ => {}
    }
}
