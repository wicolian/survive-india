//! Real clips through the two small helpers.
//!
//! `cargo run -p reach --example say --features native -- how|which kn-IN en-IN clip.wav...`
//!
//! `how`: "How do I say this?" `which`: which language was it, and did the player leave the language of the street?

use reach::{native::*, Reach};
use sarvam::{wav::Wav, Limit};
use serde_json::json;
use strict_ear::Lang;

#[tokio::main(flavor = "current_thread")]
async fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [what, lang, player, clips @ ..] = args.as_slice() else { panic!("say how|which LANG PLAYER CLIP...") };
    let read = |code: &str| serde_json::from_value::<Lang>(code.into()).expect("a language such as kn-IN");
    let (lang, player) = (read(lang), read(player));
    let mut net = Native::cached(std::env::var("REACH_CACHE").unwrap_or("cache/reach".into()));
    net.offline = std::env::var("REACH_OFFLINE").is_ok();
    let net = std::rc::Rc::new(net);
    let reach = Reach::new(net.clone(), key().expect("SARVAM_API_KEY"));
    for path in clips {
        let wav = std::fs::read(path).expect("a clip");
        let seconds = Wav::read(&wav).unwrap().seconds();
        let limit = Limit::new(15_000, 1);
        let line = match what.as_str() {
            "how" => reach.how_do_i_say(&wav, seconds, lang, player, limit).await.map(|r| json!({"phrase": r.value, "ms": r.ms, "rupees": r.cost.rupees()})),
            _ => reach.which_language(&wav, seconds, limit).await.map(
                |r| json!({"spoken": r.value, "switched": r.value.switched(lang), "ms": r.ms, "rupees": r.cost.rupees()}),
            ),
        };
        println!("{path} {}", line.unwrap_or_else(|e| json!({"error": e.reason(), "why": e.to_string()})));
    }
    if let Ok(dir) = std::env::var("REACH_TAPE") {
        std::fs::write(format!("{dir}/{what}.json"), serde_json::to_string_pretty(&net.tape.take()).unwrap()).unwrap();
    }
}
