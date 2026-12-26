//! Real people who said the right word, and the ear of free speech: how often would the driver ask about it?
//!
//! `cargo run -p edge --example free_speech <clips.jsonl>`. It needs SARVAM_API_KEY. Answers are kept in .wrangler/free-speech,
//! so a second run is free. One line for each clip: {"id", "wav", "lang", "whole"}, where `whole` is the answer of plain Saaras to
//! the whole clip as lab/human keeps it. The sound of these people stays outside of this repo.

use edge::desk::{clip, Desk, LONGEST_LISTEN};
use engine::Library;
use futures_util::future::join_all;
use sarvam::native::{key, Native};
use sarvam::Sarvam;
use std::collections::BTreeMap;
use strict_ear::{Lang, ProbeResult};

#[derive(serde::Deserialize)]
struct Row {
    id: String,
    wav: String,
    lang: Lang,
    whole: ProbeResult,
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../..");
    let file = std::env::args().nth(1).ok_or("give the file with the clips")?;
    let rows = std::fs::read_to_string(file)?.lines().map(serde_json::from_str).collect::<Result<Vec<Row>, _>>()?;
    let library = Library::built_in();
    let sarvam = Sarvam::new(Native::cached(format!("{root}/.wrangler/free-speech")), key().ok_or("SARVAM_API_KEY is not set")?);
    // Language: clips, clips with a word that was heard again, listens, clips with a question, micros.
    let mut all: BTreeMap<String, [u64; 5]> = BTreeMap::new();
    // One clip at a time: a slow build that works on many at once runs out of the time that a listen has.
    for some in rows.chunks(1) {
        let done = join_all(some.iter().map(|r| async {
            let scene = library.scenes.iter().find(|s| s.lang == r.lang).ok_or("no scene")?;
            let sound = clip(&std::fs::read(&r.wav)?, LONGEST_LISTEN).map_err(|f| format!("{f:?}"))?;
            let desk = Desk::new(&sarvam, &library);
            let asks = desk.near_words(&sound, &r.whole, scene).await;
            Ok::<_, Box<dyn std::error::Error>>((desk.listens(), desk.notes(), desk.spent().micros, asks))
        }))
        .await;
        for (r, one) in some.iter().zip(done) {
            let (listens, failed, micros, asks) = one?;
            let sum = all.entry(edge::desk::code(r.lang).into()).or_default();
            for (n, more) in sum.iter_mut().zip([1, (listens > 0) as u64, listens as u64, asks.is_some() as u64, micros]) {
                *n += more;
            }
            // A listen that failed can blame nobody, so with one of these the count says too little.
            for why in failed {
                println!("{}: {why}", r.id);
            }
            for w in asks.iter().flat_map(|a| &a.words) {
                println!("{}: asks {} or {} | {}", r.id, w.meant, w.heard, r.whole.text);
            }
        }
    }
    for (lang, [clips, again, listens, asked, micros]) in all {
        println!("{lang}: {clips} clips, {again} with a word heard again, {listens} listens, {asked} questions, {:.2} rupees", micros as f64 / 1e6);
    }
    Ok(())
}
