//! OpenWrite — Tauri 2 backend.
//!
//! De frontend draait in de systeem-webview en gebruikt twee eigen commando's voor
//! bestandsuitwisseling:
//!  * `read_binary_file(path)`  — leest een bestand dat de gebruiker via de dialoogplugin koos.
//!  * `save_binary_file(path, data)` — schrijft een bestand naar een pad dat de gebruiker koos.
//!
//! Beide commando's krijgen het pad uitsluitend van de native bestandsdialoog
//! (`@tauri-apps/plugin-dialog`). Bestanden worden nooit automatisch uitgevoerd en er worden
//! geen macros of scripts uit documenten gestart. De limieten voorkomen dat een per ongeluk
//! gekozen enorm bestand het geheugen van de app uitput.

use std::fs;
use std::path::Path;

/// Maximale grootte van een te lezen bestand (200 MB).
const MAX_READ_BYTES: u64 = 200 * 1024 * 1024;
/// Maximale grootte van een te schrijven bestand (300 MB).
const MAX_WRITE_BYTES: usize = 300 * 1024 * 1024;

/// Leest een bestand als ruwe bytes en geeft die als getallenreeks aan de frontend terug.
#[tauri::command]
fn read_binary_file(path: String) -> Result<Vec<u8>, String> {
    if path.trim().is_empty() {
        return Err("Geen bestandspad opgegeven.".into());
    }
    let p = Path::new(&path);
    let meta = fs::metadata(p).map_err(|e| format!("Bestand niet gevonden of niet leesbaar: {e}"))?;
    if !meta.is_file() {
        return Err("Het gekozen pad is geen bestand.".into());
    }
    if meta.len() > MAX_READ_BYTES {
        return Err(format!(
            "Het bestand is te groot ({} MB). De limiet is {} MB.",
            meta.len() / (1024 * 1024),
            MAX_READ_BYTES / (1024 * 1024)
        ));
    }
    fs::read(p).map_err(|e| format!("Lezen mislukt: {e}"))
}

/// Schrijft ruwe bytes naar het door de gebruiker gekozen pad. Ontbrekende bovenliggende mappen
/// worden aangemaakt.
#[tauri::command]
fn save_binary_file(path: String, data: Vec<u8>) -> Result<(), String> {
    if path.trim().is_empty() {
        return Err("Geen bestandspad opgegeven.".into());
    }
    if data.len() > MAX_WRITE_BYTES {
        return Err("Het te schrijven bestand is te groot.".into());
    }
    let p = Path::new(&path);
    if let Some(parent) = p.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent).map_err(|e| format!("Map aanmaken mislukt: {e}"))?;
        }
    }
    fs::write(p, &data).map_err(|e| format!("Schrijven mislukt: {e}"))
}

/// Start de Tauri-applicatie. Dezelfde entrypoint werkt voor desktop en mobiel (Android/iOS).
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![read_binary_file, save_binary_file])
        .run(tauri::generate_context!())
        .expect("Fout bij het starten van OpenWrite");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn read_and_write_roundtrip() {
        let dir = std::env::temp_dir().join(format!("wrp-test-{}", std::process::id()));
        let file = dir.join("proef.bin");
        let data = vec![0u8, 1, 2, 3, 250, 255];
        save_binary_file(file.to_string_lossy().to_string(), data.clone()).expect("schrijven");
        let back = read_binary_file(file.to_string_lossy().to_string()).expect("lezen");
        assert_eq!(back, data);
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn empty_path_is_rejected() {
        assert!(read_binary_file(String::new()).is_err());
        assert!(save_binary_file(String::new(), vec![1]).is_err());
    }
}
