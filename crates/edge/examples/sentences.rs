//! Asks the real model to read each line of eval/sentences.json, and shows what the engine makes of it.
//!
//! `cargo run -p edge --example sentences [-- --write]`. It needs SARVAM_API_KEY. Answers are kept in
//! .wrangler/sentences, so a second run is free. `--write` puts the readings into the file for the test.
//! After them it asks for the tone of each line of eval/tones.json.

use edge::desk::Desk;
use engine::{understand, Act, Library};
use futures_util::future::join_all;
use sarvam::native::{key, Native};
use sarvam::Sarvam;
use serde_json::{json, Value};

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../..");
    let file = format!("{root}/crates/edge/eval/sentences.json");
    let mut all: Value = serde_json::from_str(&std::fs::read_to_string(&file)?)?;
    let library = Library::built_in();
    let scene = library.scene("bengaluru-auto").ok_or("the scene is missing")?;
    let numbers = library.numbers(scene.lang).ok_or("the numbers are missing")?;
    let sarvam = Sarvam::new(Native::cached(format!("{root}/.wrangler/sentences")), key().ok_or("SARVAM_API_KEY is not set")?);
    let desk = Desk::new(&sarvam, &library);
    let rows = all["rows"].as_array_mut().ok_or("no rows")?;
    let mut wrong = 0;
    for some in rows.chunks_mut(6) {
        let readings = join_all(some.iter().map(|r| {
            let (line, asked) = (r["line"].as_str().unwrap_or(""), r["asked"].as_u64().unwrap_or(0) as u32);
            desk.read(scene, line, asked)
        }))
        .await;
        for (row, reading) in some.iter_mut().zip(readings) {
            let (line, asked) = (row["line"].as_str().unwrap_or(""), row["asked"].as_u64().unwrap_or(0) as u32);
            let said = understand(reading.as_ref().map(|l| &l.reading), line, scene, numbers, asked);
            let good = |field: &str, v: Value| row[field].as_array().is_some_and(|a| a.contains(&v));
            // In the bargain the engine does the same thing for a wish and for other talk.
            let act = if asked > 0 && said.act == Act::Want { Act::Other } else { said.act };
            if !good("acts", json!(act)) || !good("offers", json!(said.offer)) {
                wrong += 1;
                println!("WRONG {line} ({})\n      model {reading:?}\n      engine {said:?}", row["meaning"]);
            }
            row["reading"] = json!(reading.map(|l| l.reading));
        }
    }
    println!("{wrong} of {} acts wrong", rows.len());
    let tones: Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}/crates/edge/eval/tones.json"))?)?;
    let tones = tones["rows"].as_array().ok_or("no rows")?;
    let mut labels = Vec::new();
    for some in tones.chunks(6) {
        labels.extend(join_all(some.iter().map(|r| async {
            let lang = edge::desk::lang(r["lang"].as_str()?)?;
            desk.read(library.scenes.iter().find(|s| s.lang == lang)?, r["line"].as_str()?, 220).await
        })).await);
    }
    let mut off = 0;
    for (row, label) in tones.iter().zip(labels) {
        let ok = label.as_ref().is_some_and(|l| row["tones"].as_array().is_some_and(|t| t.contains(&json!(l.tone))));
        off += !ok as u32;
        let label = label.map(|l| (l.tone, l.tone_word));
        println!("{} {} ({}): {label:?}", if ok { "ok   " } else { "WRONG" }, row["line"], row["meaning"]);
    }
    println!("{off} of {} tones wrong, {:.3} rupees", tones.len(), desk.spent().micros as f64 / 1e6);
    // A line that got no answer is read without the model, so it proves nothing about the question to the model.
    let failed = desk.notes();
    println!("{} calls failed: {failed:?}", failed.len());
    if std::env::args().any(|a| a == "--write") {
        std::fs::write(&file, serde_json::to_string_pretty(&all)? + "\n")?;
    }
    Ok(())
}
