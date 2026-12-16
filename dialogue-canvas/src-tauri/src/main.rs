#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    fs,
    io::{self, Write},
    path::PathBuf,
};
use tauri::Window;

#[derive(serde::Serialize)]
struct Document {
    path: PathBuf,
    text: String,
}

fn dialog(window: &Window) -> rfd::FileDialog {
    rfd::FileDialog::new()
        .set_parent(window)
        .add_filter("Проект Dialogue Canvas", &["json"])
}

#[tauri::command]
async fn open_project(window: Window) -> Result<Option<Document>, String> {
    let Some(path) = dialog(&window).set_title("Открыть проект").pick_file() else {
        return Ok(None);
    };
    let text = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    Ok(Some(Document { path, text }))
}

fn write_project(path: &PathBuf, text: &str) -> io::Result<()> {
    let mut tmp =
        tempfile::NamedTempFile::new_in(path.parent().unwrap_or(std::path::Path::new(".")))?;
    tmp.write_all(text.as_bytes())?;
    tmp.as_file().sync_all()?;
    tmp.persist(path)?;
    Ok(())
}

#[tauri::command]
async fn save_project(
    window: Window,
    path: Option<PathBuf>,
    name: String,
    text: String,
) -> Result<Option<PathBuf>, String> {
    let Some(path) = path.or_else(|| {
        dialog(&window)
            .set_title("Сохранить проект")
            .set_file_name(name)
            .save_file()
    }) else {
        return Ok(None);
    };
    if !path
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("json"))
    {
        return Err("Выберите файл с расширением .json".into());
    }
    write_project(&path, &text).map_err(|e| e.to_string())?;
    Ok(Some(path))
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![open_project, save_project])
        .run(tauri::generate_context!())
        .expect("Ошибка запуска Dialogue Canvas");
}
