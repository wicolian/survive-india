//! Puts every content file into the binary.

use std::{env, fs, path::Path};

fn main() {
    // SURVIVE_CONTENT plays another folder, for example the example files of the tests.
    println!("cargo:rerun-if-env-changed=SURVIVE_CONTENT");
    let own = Path::new(&env::var("CARGO_MANIFEST_DIR").unwrap()).join("../../content");
    let content = env::var("SURVIVE_CONTENT").map_or(own, Into::into);
    let mut out = String::new();
    for kind in ["scenes", "numbers", "tips", "pairs", "tone", "gentle", "again", "stories"] {
        let dir = content.join(kind);
        println!("cargo:rerun-if-changed={}", dir.display());
        let mut files: Vec<_> = fs::read_dir(&dir).into_iter().flatten().flatten().map(|e| e.path()).collect();
        files.retain(|p| p.extension().is_some_and(|e| e == "json"));
        files.sort();
        out.push_str(&format!("pub static {}: &[(&str, &str)] = &[\n", kind.to_uppercase()));
        for f in files {
            println!("cargo:rerun-if-changed={}", f.display());
            let name = f.file_stem().unwrap().to_str().unwrap().to_string();
            out.push_str(&format!("    ({name:?}, include_str!({:?})),\n", f.canonicalize().unwrap()));
        }
        out.push_str("];\n");
    }
    // How good the ear is in each language, and how good Saaras is in the 12 that have no voice, from tests with real people.
    for (name, file) in [("PROOF", "../../lab/human/languages.json"), ("REPORT", "../../lab/languages/report.json")] {
        let proof = Path::new(&env::var("CARGO_MANIFEST_DIR").unwrap()).join(file);
        println!("cargo:rerun-if-changed={}", proof.display());
        match proof.canonicalize() {
            Ok(p) => out.push_str(&format!("pub static {name}: Option<&str> = Some(include_str!({p:?}));\n")),
            Err(_) => out.push_str(&format!("pub static {name}: Option<&str> = None;\n")),
        }
    }
    println!("cargo:rerun-if-changed={}", content.display());
    println!("cargo:rerun-if-changed=build.rs");
    fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("content.rs"), out).unwrap();
}
