//! What does the driver answer to a line that is about something else? 12 lines go through a whole turn of a ride at his price, with the
//! real model. The mock stands in for the ear only: it writes exactly these words.
//!
//! `cargo run -p edge --example odd_lines [-- <rounds>] [--first] ["<scene>|<line>" ...]`. It needs SARVAM_API_KEY and costs about 0.5 rupees a round.
//! `--short`: eight English questions or odd offers, then eight ordinary price moves (including two first quotes).
//! `--first`: the lines come before anybody named a place. The time is from the end of the listen to the words of his answer.

use edge::desk::Desk;
use edge::play::Street;
use edge::sound::Signer;
use engine::Library;
use sarvam::mock::{speech, Mock};
use sarvam::native::{key, Native};
use sarvam::{Limit, NetError, Request, Response, Sarvam, Transport};
use std::cell::Cell;
use std::future::Future;

/// Scene, line as speech-to-text writes it, what it means.
const LINES: [(&str, &str, &str); 12] = [
    ("bengaluru-auto", "ನನಗೆ 3 ಆನೆ ಬೇಕು, ಹಾಡು ಕೇಳು.", "Give me 3 elephants, sing a song"),
    ("bengaluru-auto", "ನಿಮ್ಮ ಆಟೋ ಚಂದ್ರನ ಮೇಲೆ ಹೋಗುತ್ತಾ?", "Does your auto go to the moon?"),
    ("bengaluru-auto", "ದಾರಿಯಲ್ಲಿ ಟ್ರಾಫಿಕ್ ಇದೆಯಾ?", "Is there traffic on the way?"),
    ("bengaluru-auto", "ನನ್ನ ಬೆಕ್ಕು ನಿನ್ನೆ ಪೊಲೀಸ್ ಆಯ್ತು", "My cat became a policeman yesterday"),
    ("bengaluru-auto", "ಆಪ್ ಕಾ ನಾಮ್ ಕ್ಯಾ ಹೈ?", "What is your name? (Hindi)"),
    ("bengaluru-auto", "ಕ್ಯಾ ಆಪ್ ಸಮೋಸಾ ಖಾತೇ ಹೈ?", "Do you eat samosas? (Hindi)"),
    ("bengaluru-auto", "ಕ್ಯಾನ್ ಯು ಡ್ಯಾನ್ಸ್ ಆನ್ ದಿ ರೂಫ್?", "Can you dance on the roof? (English)"),
    ("bengaluru-auto", "I want to marry your auto", "(English)"),
    ("chennai-auto", "எனக்கு ஒரு புலி வேணும், ஒரு பாட்டு பாடுங்க", "I want a tiger, sing a song"),
    ("chennai-auto", "உங்க ஆட்டோ பறக்குமா?", "Does your auto fly?"),
    ("delhi-auto", "मुझे तीन हाथी चाहिए, एक गाना गाओ", "I want three elephants, sing a song"),
    ("delhi-auto", "आपकी शादी हो गई क्या?", "Are you married?"),
];

const ENGLISH: [&str; 8] = [
    "Can I pay you in mangoes?",
    "Can I sing you a song for a discount?",
    "Are you married?",
    "Can we race that bus?",
    "Does your auto fly to the moon?",
    "My cat is a police officer.",
    "Can my goat sit in front?",
    "Will you take a dosa instead of cash?",
];

/// Transcript, English meaning, and whether to start before the first quote.
const PRICES: [(&str, &str, bool); 8] = [
    ("ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ ಬರ್ತೀರಾ?", "Will you come to Majestic?", true),
    ("ಇಲ್ಲಿ ಬನ್ನಿ ಅಣ್ಣ, ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ ಎಷ್ಟು ಆಗುತ್ತೆ?", "How much to Majestic?", true),
    ("ಬೇಡ ಅಣ್ಣ, ತುಂಬಾ ಜಾಸ್ತಿ", "No, too much", false),
    ("ಅಣ್ಣ, ಸ್ವಲ್ಪ ಕಡಿಮೆ ಮಾಡಿ", "Make it a little less", false),
    ("ನೂರ ಇಪ್ಪತ್ತು ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ", "I will give 120 rupees", false),
    ("ಅಣ್ಣ, ಐವತ್ತು ರೂಪಾಯಿಗೆ ಬರ್ತೀರಾ?", "Will you come for 50 rupees?", false),
    ("ಬೇರೆ ಆಟೋ ನೋಡ್ತೀನಿ", "I will find another auto", false),
    ("ಸರಿ, ಹೋಗೋಣ", "Okay, let us go", false),
];

/// The ear of the mock, and the real Sarvam for everything else.
struct Half {
    real: Native,
    ear: Mock,
}

impl Transport for Half {
    async fn send(&self, r: Request) -> Result<Response, NetError> {
        if r.url.ends_with("/speech-to-text") { self.ear.send(r).await } else { self.real.send(r).await }
    }
    fn sleep(&self, ms: u32) -> impl Future<Output = ()> + 'static {
        self.real.sleep(ms)
    }
    fn now_ms(&self) -> u64 {
        self.real.now_ms()
    }
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let rounds: usize = args.iter().find_map(|a| a.parse().ok()).unwrap_or(1);
    let first = args.iter().any(|a| a == "--first");
    let own: Vec<_> = args.iter().filter_map(|a| a.split_once('|')).map(|(scene, line)| (scene, line, line)).collect();
    let lines: Vec<_> = if args.iter().any(|a| a == "--short") {
        ENGLISH.into_iter().map(|line| (line, line, false)).chain(PRICES)
            .map(|(line, means, start)| ("bengaluru-auto", line, means, start)).collect()
    } else {
        let lines = if own.is_empty() { LINES.to_vec() } else { own };
        lines.into_iter().map(|(id, line, means)| (id, line, means, first)).collect()
    };
    let library = Library::built_in();
    let signer = Signer::new("k");
    let sarvam = Sarvam::new(Half { real: Native::default(), ear: Mock::default() }, key().ok_or("SARVAM_API_KEY is not set")?);
    let now = 1_800_000_000_000;
    let (mut words, mut whole) = (vec![], vec![]);
    // The first call opens the connection. That is not his thinking.
    let warm = sarvam.chat(sarvam::Chat { model: sarvam::TALK, system: "Say ok.", messages: &[("user", "ok".into())], max_tokens: 5, temperature: 0.0, schema: None }, Limit::new(5_000, 1)).await?;
    let mut micros = warm.cost.micros;
    for round in 1..=rounds {
        for &(id, line, means, first) in &lines {
            let scene = library.scene(id).ok_or("no such scene")?;
            let street = Street { desk: Desk::new(&sarvam, &library).fixed_replies(), signer: &signer };
            let (mut session, _) = street.start(scene, "0".repeat(32), "en-IN", now);
            if !first {
                let want = scene.hints.iter().find(|h| h.id == "want-1").ok_or("no line for the place")?;
                street.turn(&mut session, &speech(&want.text), None, now).await.map_err(|f| format!("{f:?}"))?;
            }
            micros += street.desk.spent().micros;
            let asked = session.game.asked;
            let street = Street { desk: Desk::new(&sarvam, &library), signer: &signer };
            let (from, spoke) = (street.desk.now(), Cell::new(0));
            let out = street.turn_with(&mut session, &speech(line), None, now, |_| spoke.set(street.desk.now() - from)).await.map_err(|f| format!("{f:?}"))?;
            let all = street.desk.now() - from;
            words.push(spoke.get());
            whole.push(all);
            micros += street.desk.spent().micros;
            let heard = out.heard.map(|h| format!("{} ({})", h.roman, h.meaning.unwrap_or_default()));
            // The key has a limit for each minute, and the live street uses it too.
            tokio::time::sleep(std::time::Duration::from_millis(2_000)).await;
            let count = out.npc.text.split_whitespace().count();
            let chars = out.npc.text.chars().count();
            println!("{round} | {means} | {} | {} | {} -> {} | {} ms, all {all} ms | {count} words, {chars} chars | heard: {} | {:?}", out.npc.text, out.npc.meaning, asked, out.money.asked, spoke.get(), heard.unwrap_or_default(), street.desk.notes());
        }
    }
    words.sort_unstable();
    whole.sort_unstable();
    let median = |times: &[u64]| (times[(times.len() - 1) / 2] + times[times.len() / 2]) as f64 / 2.0;
    println!("words: median {} ms, slowest {} ms. Whole turn: median {} ms, slowest {} ms. {:.3} rupees", median(&words), words[words.len() - 1], median(&whole), whole[whole.len() - 1], micros as f64 / 1e6);
    Ok(())
}
