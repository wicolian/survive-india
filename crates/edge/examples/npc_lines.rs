//! What the driver says and what the player reads under it: 30 moments of a ride, in English and in Hindi, from the real model.
//!
//! `cargo run -p edge --example npc_lines`. It needs SARVAM_API_KEY and costs about half a rupee. A person has to read the answers:
//! the meaning must be the same line, said to "you".

use edge::desk::{Desk, Feel, Past};
use engine::{Day, Library, Mood, Move, Tone};
use futures_util::future::join_all;
use sarvam::native::{key, Native};
use sarvam::Sarvam;

use Feel::{Learner, Local, Visitor};
use Mood::{Angry, Annoyed, Happy, Idle, Leaving};

const MOMENTS: [(&str, Move, Mood, Feel, Tone, &str); 30] = [
    ("bengaluru-auto", Move::AskWant, Idle, Learner, Tone::Plain, "ನಮಸ್ಕಾರ ಅಣ್ಣ"),
    ("bengaluru-auto", Move::AskWant, Happy, Learner, Tone::Polite, "ನಮಸ್ಕಾರ ಅಣ್ಣ, ಊಟ ಆಯ್ತಾ"),
    ("bengaluru-auto", Move::AskWant, Idle, Visitor, Tone::Plain, "hello how are you"),
    ("bengaluru-auto", Move::Quote, Idle, Learner, Tone::Plain, "ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ ಬರ್ತೀರಾ"),
    ("bengaluru-auto", Move::Quote, Idle, Visitor, Tone::Plain, "ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ ಬರ್ತೀರಾ"),
    ("bengaluru-auto", Move::Quote, Happy, Local, Tone::Polite, "ಅಣ್ಣ, ನಾನು ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ ಹೋಗ್ಬೇಕು"),
    ("bengaluru-auto", Move::Counter, Idle, Learner, Tone::Plain, "ನೂರ ಐವತ್ತು ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ"),
    ("bengaluru-auto", Move::Counter, Happy, Learner, Tone::Polite, "ಅಣ್ಣ, ನೂರ ಅರವತ್ತು ರೂಪಾಯಿಗೆ ಬರ್ತೀರಾ"),
    ("bengaluru-auto", Move::Counter, Happy, Local, Tone::Plain, "ನಾನು ಇಲ್ಲಿ ದಿನಾ ಓಡಾಡ್ತೀನಿ, ನೂರ ಎಪ್ಪತ್ತು ರೂಪಾಯಿ ತಗೊಳ್ಳಿ"),
    ("bengaluru-auto", Move::Hold, Annoyed, Learner, Tone::Plain, "ಬೇಡ ಅಣ್ಣ, ತುಂಬಾ ಜಾಸ್ತಿ"),
    ("bengaluru-auto", Move::Hold, Angry, Learner, Tone::Rude, "(rude)"),
    ("bengaluru-auto", Move::TooLow, Idle, Visitor, Tone::Plain, "ಐವತ್ತು ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ"),
    ("bengaluru-auto", Move::TooLow, Idle, Learner, Tone::Plain, "ಎಂಬತ್ತು ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ"),
    ("bengaluru-auto", Move::CallBack, Idle, Learner, Tone::Plain, "ಬೇರೆ ಆಟೋ ನೋಡ್ತೀನಿ"),
    ("bengaluru-auto", Move::Agree, Happy, Learner, Tone::Plain, "ಸರಿ, ಹೋಗೋಣ"),
    ("bengaluru-auto", Move::Agree, Happy, Local, Tone::Polite, "ಆಯ್ತು ಅಣ್ಣ, ಬೇಗ ಹೋಗೋಣ"),
    ("bengaluru-auto", Move::Nudge, Idle, Learner, Tone::Plain, "ನಾನು ಕನ್ನಡ ಕಲೀತಾ ಇದ್ದೀನಿ"),
    ("bengaluru-auto", Move::Nudge, Idle, Learner, Tone::Plain, "ಇವತ್ತು ತುಂಬಾ ಮಳೆ"),
    ("bengaluru-auto", Move::Nudge, Happy, Learner, Tone::Polite, "ನನಗೆ ಬೆಂಗಳೂರು ತುಂಬಾ ಇಷ್ಟ"),
    ("bengaluru-auto", Move::NpcLeaves, Leaving, Visitor, Tone::Plain, "ಬೇಡ, ಬೇಡ"),
    ("bengaluru-auto", Move::Bye, Idle, Learner, Tone::Plain, "ಬೇಡ ಬಿಡಿ, ನಾನು ಬೇರೆ ಆಟೋ ನೋಡ್ತೀನಿ"),
    ("bengaluru-flowers", Move::AskWant, Idle, Learner, Tone::Plain, "ನಮಸ್ಕಾರ"),
    ("bengaluru-flowers", Move::Counter, Happy, Learner, Tone::Plain, "ನಲವತ್ತು ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ"),
    ("chennai-auto", Move::Quote, Idle, Learner, Tone::Plain, "டி நகர் போகணும்"),
    ("chennai-auto", Move::Counter, Idle, Learner, Tone::Plain, "நூற்று ஐம்பது ரூபாய் தரேன்"),
    ("hyderabad-auto", Move::Quote, Idle, Learner, Tone::Plain, "చార్మినార్ వెళ్ళాలి"),
    ("delhi-auto", Move::Counter, Happy, Learner, Tone::Polite, "भैया, डेढ़ सौ रुपये ले लो"),
    ("mumbai-auto", Move::AskWant, Idle, Learner, Tone::Plain, "नमस्कार"),
    ("kolkata-taxi", Move::Counter, Idle, Learner, Tone::Plain, "দেড়শো টাকা দেব"),
    ("kochi-auto", Move::Hold, Idle, Learner, Tone::Plain, "ഇത് കൂടുതലാണ്"),
];

/// On a second ride the driver knows what day it is, and the player can speak of it.
const DAYS: [(Day, &str); 5] = [
    (Day::Rain, "ಇವತ್ತು ತುಂಬಾ ಮಳೆ"), (Day::First, "ನಾನೇ ಮೊದಲ ಗಿರಾಕಿನಾ"), (Day::Cricket, "ನಿನ್ನೆ ಮ್ಯಾಚ್ ನೋಡಿದ್ರಾ"),
    (Day::Queue, "ಪೆಟ್ರೋಲ್ ಬಂಕ್‌ನಲ್ಲಿ ಸಾಲು ಇತ್ತಾ"), (Day::Home, "ನಿಮ್ಮ ಮನೆ ದಾರಿಯಲ್ಲೇ ಇದೆಯಾ"),
];

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let library = Library::built_in();
    let sarvam = Sarvam::new(Native::default(), key().ok_or("SARVAM_API_KEY is not set")?);
    let desk = Desk::new(&sarvam, &library);
    for ui in ["en-IN", "hi-IN"] {
        for (n, some) in MOMENTS.chunks(3).enumerate() {
            let said = join_all(some.iter().map(|(scene, mv, mood, feel, tone, line)| async {
                let scene = library.scene(scene)?;
                desk.word(scene, *mv, *mood, *feel, *tone, line, ui, scene.money.fair, None, Past::default()).await
            }))
            .await;
            // The key has a limit for each minute, and the live game uses it too.
            tokio::time::sleep(std::time::Duration::from_secs(4)).await;
            for (i, (m, w)) in some.iter().zip(said).enumerate() {
                let (text, meaning) = w.map_or(("refused".into(), String::new()), |w| (w.text, w.meaning));
                println!("{ui} {:2} {:?} | {text} | {meaning}", n * 3 + i + 1, m.1);
            }
        }
    }
    let scene = library.scene("bengaluru-auto").ok_or("the scene is missing")?;
    for ui in ["en-IN", "hi-IN"] {
        tokio::time::sleep(std::time::Duration::from_secs(4)).await;
        let said = join_all(DAYS.iter().map(|(day, line)| desk.word(scene, Move::Nudge, Idle, Learner, Tone::Plain, line, ui, scene.money.fair, Some(*day), Past::default()))).await;
        for ((day, _), w) in DAYS.iter().zip(said) {
            let (text, meaning) = w.map_or(("refused".into(), String::new()), |w| (w.text, w.meaning));
            println!("{ui} {day:?} | {text} | {meaning}");
        }
    }
    println!("{:.3} rupees. {:?}", desk.spent().micros as f64 / 1e6, desk.notes());
    Ok(())
}
