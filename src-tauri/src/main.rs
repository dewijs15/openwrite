// Voorkomt een extra consolevenster op Windows in releasebuilds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    openwrite_lib::run()
}
