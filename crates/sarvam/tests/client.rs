//! The client against the mock: what it sends, what it makes of each answer, and what it does when things go wrong.

use sarvam::mock::{fields, speech, Fault, Mock};
use sarvam::wav::Wav;
use sarvam::*;
use serde_json::{json, Value};

const STT: &str = "/speech-to-text";
const LIMIT: Limit = Limit::new(5_000, 3);

fn client(mock: Mock) -> Sarvam<Mock> {
    Sarvam::new(mock, "test-key")
}

fn listen<'a>(clip: &Wav, keyterms: &'a [String]) -> Listen<'a> {
    Listen { wav: clip.write(), seconds: clip.seconds(), lang: "kn-IN", mode: Mode::Verbatim, keyterms, times: true }
}

#[tokio::test]
async fn listening_sends_the_form_of_the_docs_and_gives_back_words_with_times() {
    let s = client(Mock::default());
    let clip = speech("ನಮ್ಮ ಹಳ್ಳಿ");
    let terms = ["ಹಳ್ಳಿ".to_string(), "New Delhi".to_string()];
    let r = s.listen(listen(&clip, &terms), LIMIT).await.unwrap();

    assert_eq!(r.value.text, "ನಮ್ಮ ಹಳ್ಳಿ");
    let second = &r.value.words[1];
    // The times are good enough to cut the word out and hear it alone.
    let alone = clip.cut(second.start, second.end, 0.05).unwrap();
    assert_eq!(s.listen(listen(&alone, &[]), LIMIT).await.unwrap().value.text, "ಹಳ್ಳಿ");

    let sent = &s.net.calls(STT)[0];
    assert_eq!(sent.url, "https://api.sarvam.ai/speech-to-text");
    assert_eq!(sent.header("api-subscription-key"), Some("test-key"));
    let form = fields(sent);
    let field = |k: &str| String::from_utf8(form[k].clone()).unwrap();
    assert_eq!(
        [field("model"), field("mode"), field("language_code"), field("timestamp_granularity")],
        ["saaras:v4", "verbatim", "kn-IN", "word"]
    );
    assert_eq!(serde_json::from_str::<Value>(&field("keyterms")).unwrap(), json!(terms));
    assert_eq!(Wav::read(&form["file"]).unwrap(), clip);
    assert_eq!(r.cost.seconds, clip.seconds().ceil() as u32);
}

#[tokio::test]
async fn a_word_without_a_time_is_left_out_and_null_words_are_fine() {
    let s = client(Mock::default());
    let body = r#"{"request_id":null,"transcript":" a b ","language_code":null,
        "words":[{"text":"a","start":0.1,"end":0.4},{"text":"b","start":null,"end":null}]}"#;
    s.net.fault(STT, Fault::Body(body));
    s.net.fault(STT, Fault::Body(r#"{"request_id":null,"transcript":"","language_code":null,"words":null}"#));
    let clip = speech("a b");
    let r = s.listen(listen(&clip, &[]), LIMIT).await.unwrap().value;
    assert_eq!((r.text.as_str(), r.words.len()), ("a b", 1));
    assert_eq!(s.listen(listen(&clip, &[]), LIMIT).await.unwrap().value, Heard::default());
}

#[tokio::test]
async fn a_busy_or_broken_server_is_tried_again_and_a_refusal_is_not() {
    let clip = speech("a");
    // (faults, calls made, the error in the end)
    let table: Vec<(Vec<Fault>, usize, Option<Error>)> = vec![
        (vec![Fault::Status(503), Fault::Network], 3, None),
        (vec![Fault::RetryAfter(1.0)], 2, None),
        (vec![Fault::Status(429); 3], 3, Some(Error::Busy { retry_after: None })),
        (vec![Fault::Status(500); 3], 3, Some(Error::Server { status: 500 })),
        // Longer than the whole call may take, so there is no point in waiting.
        (vec![Fault::RetryAfter(30.0)], 1, Some(Error::Busy { retry_after: Some(30.0) })),
        (vec![Fault::Status(402)], 1, Some(Error::NoCredit)),
        (vec![Fault::Status(403)], 1, Some(Error::Key)),
        (vec![Fault::Status(400)], 1, Some(Error::Refused { status: 400, message: "mock fault".into() })),
    ];
    for (faults, calls, error) in table {
        let s = client(Mock::default());
        faults.iter().for_each(|f| s.net.fault(STT, f.clone()));
        let before = s.net.now_ms();
        let got = s.listen(listen(&clip, &[]), LIMIT).await;
        assert_eq!(got.err(), error, "{faults:?}");
        assert_eq!(s.net.calls(STT).len(), calls, "{faults:?}");
        if matches!(faults[0], Fault::RetryAfter(s) if s < 5.0) {
            assert!(s.net.now_ms() - before >= 1_000, "it must wait as long as it was told");
        }
    }
    let s = client(Mock::default());
    s.net.fault(STT, Fault::Body("<html>gateway</html>"));
    assert!(matches!(s.listen(listen(&clip, &[]), LIMIT).await, Err(Error::Shape(_))));
}

#[tokio::test]
async fn each_try_that_may_be_on_the_bill_counts() {
    let clip = speech("a");
    let table: Vec<(Vec<Fault>, u64)> = vec![
        (vec![], 1),
        (vec![Fault::Status(429); 3], 0),
        (vec![Fault::Status(429)], 1),
        (vec![Fault::Status(503), Fault::Network], 3),
        // The last answer costs nothing, but the two before it may.
        (vec![Fault::Status(503), Fault::Status(503), Fault::Status(429)], 2),
    ];
    for (faults, charged) in table {
        let s = client(Mock::default());
        faults.iter().for_each(|f| s.net.fault(STT, f.clone()));
        let answer = s.listen(listen(&clip, &[]), LIMIT).await;
        assert_eq!(s.charged(&answer), charged, "{faults:?}");
    }
}

#[tokio::test]
async fn the_time_limit_covers_the_whole_call() {
    let clip = speech("a");
    let s = client(Mock::default());
    s.net.slow(STT, 9_000);
    let before = s.net.now_ms();
    let error = s.listen(listen(&clip, &[]), Limit::new(700, 3)).await.unwrap_err();
    assert_eq!(error, Error::Timeout);
    assert!(error.may_cost());
    assert!((700..800).contains(&(s.net.now_ms() - before)));
}

#[tokio::test]
async fn speaking_translating_and_voice_copy() {
    let s = client(Mock::default().translation("ಹಲ್ಲಿ", "lizard"));
    let ask = |codec| Speak { text: "ಬನ್ನಿ", lang: "kn-IN", model: VOICE, speaker: "a_kn_b", pace: 0.8, codec };
    let r = s.speak(ask(Codec::Wav), LIMIT).await.unwrap();
    assert_eq!(Wav::read(&r.value).unwrap(), speech("ಬನ್ನಿ"));
    // 5 characters at 2 rupees for 1,000.
    assert_eq!((r.cost.chars, r.cost.rupees()), (5, 0.01));
    s.speak(ask(Codec::Mp3), LIMIT).await.unwrap();
    let sent: Value = serde_json::from_slice(&s.net.calls("/text-to-speech/stream")[1].body).unwrap();
    assert_eq!(
        sent,
        json!({"text": "ಬನ್ನಿ", "language_code": "kn-IN", "model": "bulbul:v4-flash", "speaker": "a_kn_b", "pace": 0.8,
               "output_audio_codec": "mp3", "output_audio_bitrate": "64k"})
    );
    assert_eq!(s.translate("ಹಲ್ಲಿ", "kn-IN", "en-IN", LIMIT).await.unwrap().value, "lizard");

    let sample = speech("this is my own voice").write();
    let ask = CopyVoice { text: "ಬನ್ನಿ", lang: "kn-IN", sample: sample.clone(), pace: 1.0 };
    s.copy_voice(ask, LIMIT).await.unwrap();
    let form = fields(&s.net.calls("/voices/clone/stream")[0]);
    assert_eq!(form["ref_audio"], sample);
    assert!(!form.contains_key("voice_id"), "nothing may be saved at Sarvam");
}

#[tokio::test]
async fn chat_asks_for_json_when_there_is_a_schema_and_counts_real_tokens() {
    let s = client(Mock::default().chat(|b| b["response_format"]["json_schema"]["strict"].to_string()));
    let chat = |schema| Chat {
        model: TALK, system: "You are Manju.", messages: &[], max_tokens: 60, temperature: 0.4, schema,
    };
    let r = s.chat(chat(Some(json!({"type": "object"}))), LIMIT).await.unwrap();
    assert_eq!(r.value, "true");
    // The mock says 100 tokens in and 20 out.
    assert_eq!(r.cost.micros, 100 * 10 + 20 * 25);
    s.net.fault("/v2/chat/completions", Fault::Body(r#"{"choices":[{"message":{"content":null}}]}"#));
    assert!(matches!(s.chat(chat(None), LIMIT).await, Err(Error::Shape(_))));
}

/// A plain voice sends none of the three (see above), and one with feeling sends round numbers.
#[tokio::test]
async fn a_voice_with_feeling_says_how() {
    let s = client(Mock::default());
    let ask = Speak { text: "ಬನ್ನಿ", lang: "kn-IN", model: VOICE, speaker: "a_kn_b", pace: 1.08, codec: Codec::Mp3 };
    s.act(ask, Some(Acting { pitch: -0.05, loudness: 1.8, temperature: 0.9 }), LIMIT).await.unwrap();
    let sent: Value = serde_json::from_slice(&s.net.calls("/text-to-speech/stream")[0].body).unwrap();
    assert_eq!((&sent["pace"], &sent["pitch"], &sent["loudness"], &sent["temperature"]), (&json!(1.08), &json!(-0.05), &json!(1.8), &json!(0.9)));
}

#[tokio::test]
async fn the_clear_voice_asks_for_the_highest_sound_that_bulbul_streams() {
    let s = client(Mock::default());
    let ask = Speak { text: "ಬನ್ನಿ", lang: "kn-IN", model: VOICE, speaker: "a_kn_b", pace: 1.0, codec: Codec::ClearMp3 };
    s.speak(ask, LIMIT).await.unwrap();
    let sent: Value = serde_json::from_slice(&s.net.calls("/text-to-speech/stream")[0].body).unwrap();
    // Without the rate, Sarvam sends 22,050 Hz.
    assert_eq!(
        [&sent["output_audio_codec"], &sent["output_audio_bitrate"], &sent["speech_sample_rate"]],
        [&json!("mp3"), &json!("128k"), &json!(24_000)]
    );
}
