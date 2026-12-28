//! Sarvam's latest TTS model, for the drivers that it has. Here it has an invented name.

use edge::contract::TurnOut;
use edge::desk::Desk;
use edge::play::Street;
use edge::sound::{make, Feeling, Signer, Sound, PATH};
use engine::{Library, Moment};
use sarvam::mock::{speech, Fault, Mock};
use sarvam::{Sarvam, Transport};
use serde_json::{json, Value};
use std::cell::RefCell;

const TTS: &str = "/text-to-speech/stream";
const NEXT: Option<&str> = Some("voice:next");
const MANJU: &str = "chetan_kn_conversation";
const LIZARD: &str = "ಹಲ್ಲಿನಾ?!";

fn shock(signer: &Signer) -> Sound {
    let voice = Library::built_in().scene("bengaluru-auto").unwrap().npc.voice.clone();
    signer.latest(Sound::acted(LIZARD, "kn-IN", &voice, Moment::Shock, false), Feeling::Laugh)
}

/// The model and the text of each request for a voice.
fn asked(sarvam: &Sarvam<Mock>) -> Vec<(String, String)> {
    let field = |v: &Value, name: &str| v[name].as_str().unwrap().to_string();
    let bodies = sarvam.net.calls(TTS).into_iter().map(|r| serde_json::from_slice::<Value>(&r.body).unwrap());
    bodies.map(|b| (field(&b, "model"), field(&b, "text"))).collect()
}

/// The words are written out: a change of one letter gives every kept sound a new name, and all of them are paid for again.
#[tokio::test]
async fn without_the_setting_the_link_and_the_request_are_the_ones_of_before() {
    let signer = Signer::new("k").with_latest("");
    let sound = shock(&signer);
    assert_eq!(
        serde_json::to_string(&sound).unwrap(),
        r#"{"t":"ಹಲ್ಲಿನಾ?!","l":"kn-IN","m":"bulbul:v4-flash","s":"chetan_kn_conversation","p":105,"f":[22,140,100],"c":true}"#
    );
    assert_eq!(signer.url(&sound), Signer::new("k").url(&sound));
    let sarvam = Sarvam::new(Mock::default(), "k");
    let made = make(&sarvam, &sound, None).await;
    assert!(made.bytes.is_ok() && !made.latest && made.calls == 1);
    let sent = sarvam.net.calls(TTS);
    assert_eq!(sent.len(), 1);
    assert_eq!(
        serde_json::from_slice::<Value>(&sent[0].body).unwrap(),
        json!({"text": LIZARD, "language_code": "kn-IN", "model": "bulbul:v4-flash", "speaker": MANJU, "pace": 1.05, "pitch": 0.22,
               "loudness": 1.4, "temperature": 1.0, "output_audio_codec": "mp3", "output_audio_bitrate": "128k", "speech_sample_rate": 24000})
    );
}

#[tokio::test]
async fn the_latest_voice_is_asked_once_and_laughs() {
    let sarvam = Sarvam::new(Mock::default(), "k");
    let made = make(&sarvam, &shock(&Signer::new("k").with_latest(MANJU)), NEXT).await;
    assert!(made.bytes.is_ok() && made.latest && made.calls == 1);
    assert_eq!(asked(&sarvam), [("voice:next".to_string(), format!("[laugh] {LIZARD}"))]);
}

/// Whatever goes wrong, the usual voice says the line, and it never gets the mark: it would read it aloud.
#[tokio::test]
async fn when_the_latest_voice_fails_the_usual_one_says_the_line_without_the_mark() {
    let page = Fault::Body(r#"{"error": {"message": "This is no sound, and it is long enough to be taken for a short one by its size alone."}}"#);
    // The most milliseconds that the player waits longer, and the calls that may be on the bill.
    for (fault, longer, calls) in [
        (Fault::RetryAfter(8.0), 50, 1), (Fault::Status(400), 50, 1), (Fault::Status(500), 50, 2), (page, 50, 2), (Fault::Slow(30_000), 1_600, 2),
    ] {
        let sarvam = Sarvam::new(Mock::default(), "k");
        sarvam.net.fault(TTS, fault.clone());
        let start = sarvam.net.now_ms();
        let made = make(&sarvam, &shock(&Signer::new("k").with_latest(MANJU)), NEXT).await;
        assert!(made.bytes.unwrap().starts_with(b"ID3") && !made.latest && made.missed.is_some(), "{fault:?}");
        assert_eq!(asked(&sarvam)[1..], [("bulbul:v4-flash".to_string(), LIZARD.to_string())], "{fault:?}");
        assert!(sarvam.net.now_ms() - start <= longer, "{fault:?}: {} ms", sarvam.net.now_ms() - start);
        assert_eq!(made.calls, calls, "{fault:?}");
    }
}

/// A whole ride. He laughs at a lizard and at a silly bid, and sighs when he calls the player back. The lines to repeat, slow ones
/// too, and the drill words stay with the voice that teaches, and nobody ever reads a mark.
#[tokio::test]
async fn he_laughs_and_sighs_at_the_right_moment_and_only_in_his_own_lines() {
    // The model that reads what the player said. His own words are the fixed ones of the scene.
    let reads = |b: &Value| {
        let said = b["messages"].to_string();
        let (act, offer) = if said.contains("ನೋಡ್ತೀನಿ") { ("leave", None) } else if said.contains("ಹತ್ತು") { ("offer", Some(10)) } else { ("other", None) };
        json!({"act": act, "place": "none", "offer": offer, "off": null}).to_string()
    };
    let (library, signer) = (Library::built_in(), Signer::new("k").with_latest(&format!("someone_else, {MANJU}")));
    let sarvam = Sarvam::new(Mock::default().forgive("ಹಲ್ಲಿ", "ಹಳ್ಳಿ").chat(reads), "k");
    let street = Street { desk: Desk::new(&sarvam, &library), signer: &signer };
    let feeling = |link: &str| signer.open(link.strip_prefix(PATH).unwrap()).unwrap().latest;
    let check = |out: &TurnOut| {
        let teaching = out.say.iter().flat_map(|l| [&l.audio, &l.slow]).chain(out.ear.iter().flat_map(|e| &e.words).map(|w| &w.audio));
        assert!(teaching.flatten().all(|link| feeling(link).is_none()));
        let shown = serde_json::to_string(out).unwrap();
        assert!(!shown.contains("[laugh]") && !shown.contains("[sigh]"));
        feeling(out.npc.audio.as_ref().unwrap())
    };
    let (mut session, out) = street.start(library.scene("bengaluru-auto").unwrap(), "0".repeat(32), "en-IN", 0);
    assert_eq!(check(&out), Some(Feeling::Plain));
    let village = "ಅಣ್ಣ, ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ. ಈ ಊರು ನನಗೆ ಹೊಸದು";
    session.say[0].text = village.into();
    let village_line = session.say[0].id.clone();
    for (said, line, mood) in [
        (village.replace("ಹಳ್ಳಿ", "ಹಲ್ಲಿ"), Some(village_line.as_str()), Feeling::Laugh),
        ("ಅಣ್ಣ, ನಾನು ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ ಹೋಗ್ಬೇಕು".into(), None, Feeling::Plain),
        ("ಹತ್ತು ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ".into(), None, Feeling::Laugh),
        ("ಬೇರೆ ಆಟೋ ನೋಡ್ತೀನಿ".into(), None, Feeling::Sigh),
    ] {
        let early = RefCell::new(String::new());
        let out = street.turn_with(&mut session, &speech(&said), line, 1_000, |link| *early.borrow_mut() = link.into()).await.unwrap();
        assert_eq!(check(&out), Some(mood), "{said}: {}", out.npc.text);
        assert_eq!(Some(early.into_inner()), out.npc.audio, "the sound that starts early is the one of the answer");
    }
}
