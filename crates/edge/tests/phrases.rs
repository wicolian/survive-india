//! POST /v1/phrases against the mock.

use edge::contract::Fail;
use edge::desk::{judged, phrase_of, worst_listen, Desk};
use engine::{Library, State};
use sarvam::mock::{fields, speech, Fault, Mock};
use sarvam::{Cost, Sarvam};

const STT: &str = "/speech-to-text";

#[tokio::test]
async fn a_phrase_is_one_listen_in_its_language_with_no_help_and_the_answer_has_no_verdict() {
    let library = Library::built_in();
    for l in &library.heard {
        let sarvam = Sarvam::new(Mock::default(), "k");
        let desk = Desk::new(&sarvam, &library);
        let (lang, phrase) = phrase_of(&library, &l.lang, "how_much").unwrap();
        let clip = speech(&phrase.text);
        let out = desk.phrase(&clip, lang, phrase).await.unwrap();
        assert!(out.words.iter().all(|w| w.state == State::Same) && out.added.is_empty(), "{}: {out:?}", l.lang);
        assert_eq!(out.measured, l.measured);

        let calls = sarvam.net.calls(STT);
        assert_eq!((calls.len(), sarvam.net.calls("").len()), (1, 1), "{}: one call, and to nobody else", l.lang);
        let form = fields(&calls[0]);
        assert_eq!((form["language_code"].as_slice(), form["mode"].as_slice()), (l.lang.as_bytes(), &b"transcribe"[..]));
        assert!(!form.keys().any(|k| k.contains("prompt") || k.contains("term")), "{:?}", form.keys());
        assert!(desk.spent().micros == Cost::listen(clip.seconds()).micros && desk.spent().micros <= worst_listen(clip.seconds()));

        let json = serde_json::to_string(&out).unwrap();
        assert!(["verdict", "score", "slip", "tip", "audio", "wrong"].iter().all(|w| !json.contains(&format!("\"{w}"))), "{json}");
    }
}

#[tokio::test]
async fn no_words_is_a_matter_of_the_clip_and_a_wrong_name_is_refused_with_a_way_out() {
    let library = Library::built_in();
    let sarvam = Sarvam::new(Mock::default(), "k");
    let desk = Desk::new(&sarvam, &library);
    let (lang, phrase) = phrase_of(&library, "ur-IN", "thanks").unwrap();
    sarvam.net.fault(STT, Fault::Body(r#"{"request_id": "m", "transcript": " ۔", "language_code": "ur-IN"}"#));
    assert_eq!(desk.phrase(&speech(&phrase.text), lang, phrase).await.unwrap_err().kind, Fail::Audio);

    let why = |lang: &str, id: &str| phrase_of(&library, lang, id).unwrap_err().detail.unwrap();
    assert!(why("kn-IN", "thanks").contains("/v1/ear"));
    assert!(why("xx-IN", "thanks").contains("ur-IN"));
    assert!(why("ur-IN", "no_such").contains("GET /v1/phrases"));
}

#[tokio::test]
async fn another_spelling_of_the_same_sound_is_shown_as_it_was_written_and_counts_as_the_same_word() {
    let library = Library::built_in();
    let sarvam = Sarvam::new(Mock::default(), "k");
    let (lang, phrase) = phrase_of(&library, "sa-IN", "how_much").unwrap();
    let wrote = phrase.text.replace("मूल्यं", "मूल्यम्");
    assert_ne!(wrote, phrase.text);
    let out = Desk::new(&sarvam, &library).phrase(&speech(&wrote), lang, phrase).await.unwrap();
    assert!(out.words.iter().all(|w| w.state == State::Same), "{out:?}");
    assert_eq!(out.words[1].heard.as_deref(), Some("मूल्यम्"));
}

/// The ear may learn some of these. Until real people showed that it seldom blames a right word there, nobody gets a verdict.
#[test]
fn the_strict_ear_refuses_every_language_of_the_phrases_by_name_and_shows_the_way() {
    let library = Library::built_in();
    for l in &library.heard {
        let no = judged(&l.lang).unwrap_err();
        assert!(no.kind == Fail::Input && no.detail.unwrap().contains("POST /v1/phrases"), "{}", l.lang);
    }
    assert!(judged("kn-IN").is_ok() && judged("en-IN").is_ok());
    assert!(!judged("xx-IN").unwrap_err().detail.unwrap().contains("phrases"));
}
