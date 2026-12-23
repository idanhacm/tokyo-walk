//! Puts the whole walk into one web page.
//!
//!     cargo run --release -p pack [-- out.html]

use std::path::Path;
use std::process::{Command, ExitCode};
use wasm_bindgen_cli_support::Bindgen;

const LETTERS: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

fn base64(data: &[u8]) -> String {
    let mut out = String::with_capacity(data.len() / 3 * 4 + 4);
    for c in data.chunks(3) {
        let v = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        for i in 0..4 {
            out.push(if i <= c.len() { LETTERS[(v >> (18 - 6 * i) & 63) as usize] as char } else { '=' });
        }
    }
    out
}

fn main() -> ExitCode {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap();
    let out = std::env::args().nth(1).map_or(root.join("street.html"), Into::into);
    let profile = std::env::var("PROFILE").unwrap_or("release".into());

    let built = Command::new(env!("CARGO"))
        .args(["build", "-p", "walk", "--target", "wasm32-unknown-unknown", "--profile", &profile])
        .env("RUSTFLAGS", "-C target-feature=+simd128,+bulk-memory")
        .current_dir(root)
        .status();
    if !built.is_ok_and(|s| s.success()) {
        eprintln!("walk did not build. Is the target there? rustup target add wasm32-unknown-unknown");
        return ExitCode::FAILURE;
    }
    let wasm = root.join("target/wasm32-unknown-unknown").join(&profile).join("walk.wasm");
    let mut bound = Bindgen::new().input_path(wasm).no_modules(true).unwrap().typescript(false).generate_output().unwrap();
    let glue = bound.js().to_string();
    let code = bound.wasm_mut().emit_wasm();
    let Ok(light) = std::fs::read(root.join("light.bin")) else {
        eprintln!("light.bin is missing: cargo run --release -p bake -- light");
        return ExitCode::FAILURE;
    };
    let page = std::fs::read_to_string(root.join("walk/page.html")).unwrap();
    let page = page.replace("/*glue*/", &glue).replace("{wasm}", &base64(&code)).replace("{light}", &base64(&light));
    println!("code {} KB, light {} KB, page {} KB", code.len() / 1024, light.len() / 1024, page.len() / 1024);
    std::fs::write(&out, page).unwrap();
    println!("{}", out.display());
    ExitCode::SUCCESS
}
