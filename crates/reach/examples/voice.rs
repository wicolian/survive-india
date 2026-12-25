//! Does the strict ear agree with Bulbul on the lines that "Read the street" teaches? Bulbul says each line, the ear
//! checks it as it checks a player. A slip here would blame a player for a sound that the teacher makes too.
//!
//! `cargo run -p reach --example voice --features native -- kn-IN chetan_kn_conversation < lines.txt`

use reach::{code, native::*};
use sarvam::{wav::Wav, Codec, Cost, Limit, Listen, Sarvam, Speak, VOICE};
use serde_json::json;
use strict_ear::{next, plan, report, HeardWord, Lang, Mode, ProbeResult};

/// The whole account has 150 listens a minute.
const PAUSE_MS: u64 = 1100;

#[tokio::main(flavor = "current_thread")]
async fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [lang, speaker] = args.as_slice() else { panic!("voice LANG SPEAKER < LINES") };
    let lang: Lang = serde_json::from_value(lang.as_str().into()).expect("a language such as kn-IN");
    let sarvam = Sarvam::new(Native::cached(std::env::var("REACH_CACHE").unwrap_or("cache/reach".into())), key().expect("SARVAM_API_KEY"));
    let limit = Limit::new(15_000, 2);
    for line in std::io::stdin().lines().map_while(Result::ok).filter(|l| !l.trim().is_empty()) {
        let ask = Speak { text: &line, lang: code(lang), model: VOICE, speaker, pace: 0.9, codec: Codec::Wav };
        let spoken = sarvam.speak(ask, limit).await.expect("a voice");
        let mut cost: Cost = spoken.cost;
        let clip = Wav::read(&spoken.value).unwrap();
        let (plan, mut heard) = (plan(&line, lang), Vec::new());
        loop {
            let probes = next(&plan, &heard);
            if probes.is_empty() {
                break;
            }
            for probe in probes {
                let wav = probe.span.map_or(Some(clip.clone()), |(a, b)| clip.cut(a, b, 0.0)).expect("a cut");
                let mode = if probe.mode == Mode::Verbatim { sarvam::Mode::Verbatim } else { sarvam::Mode::Transcribe };
                let ask = Listen { seconds: wav.seconds(), wav: wav.write(), lang: code(lang), mode, keyterms: &[], times: probe.times };
                let r = sarvam.listen(ask, limit).await;
                tokio::time::sleep(std::time::Duration::from_millis(PAUSE_MS)).await;
                let h = r.map(|r| {
                    cost += r.cost;
                    r.value
                });
                let h = h.unwrap_or_default();
                let words = h.words.into_iter().map(|w| HeardWord { text: w.text, start: w.start, end: w.end }).collect();
                heard.push(ProbeResult { id: probe.id, text: h.text, words });
            }
        }
        let words: Vec<_> = report(&plan, &heard).words.into_iter().map(|w| json!([w.meant, w.heard, w.verdict])).collect();
        println!("{}", json!({"line": line, "words": words, "listens": heard.len(), "rupees": cost.rupees()}));
    }
}
