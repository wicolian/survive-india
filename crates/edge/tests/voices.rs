#[test]
fn character_limits_are_independent_of_rupees_and_survive_a_restart() {
    use edge::budget::{Book, Full};
    let mut b = Book::default();
    let midnight = (24 * 60 - 330) * 60_000;
    assert_eq!(b.take_eleven("a", 1, 0, 0, 0), Some(Full::Street));
    assert_eq!(b.take_eleven("a", 1, 8, 0, 0), Some(Full::You));
    assert_eq!(b.take_eleven("a", 5, 8, 5, 0), None);
    let mut b: Book = serde_json::from_str(&serde_json::to_string(&b).unwrap()).unwrap();
    assert_eq!(b.take_eleven("a", 1, 8, 5, midnight - 1), Some(Full::You));
    assert_eq!(b.take_eleven("b", 4, 8, 5, midnight - 1), Some(Full::Street));
    assert_eq!(b.take_eleven("b", 3, 8, 5, midnight - 1), None);
    assert_eq!(b.total, 0);
    assert_eq!(b.take_eleven("a", 5, 8, 5, midnight), None);
}

#[test]
fn odia_uses_the_model_code_and_ear_only_languages_have_no_second_voice() {
    use edge::eleven::{cast, language};
    assert_eq!(language("od-IN"), Some("or"));
    assert!(cast("bhubaneswar-auto", "od-IN").is_some());
    for lang in ["as", "ur", "ne", "kok", "ks", "sd", "sa", "sat", "mni", "brx", "mai", "doi"] {
        assert!(cast("bengaluru-auto", &format!("{lang}-IN")).is_none());
    }
}

#[test]
fn a_cold_line_must_fit_the_voice_allowance_and_a_refusal_releases_it() {
    use edge::budget::{Answer, Book, Limits};
    let mut b = Book::default();
    let limits = Limits::default();
    assert_eq!(b.take_bulbul("a", 70_000, 10_000, limits, 0), Answer::Spent);
    assert_eq!(b.total, 0);
    assert_eq!(b.take_bulbul("a", 70_000, 70_000, limits, 0), Answer::Yes);
    assert_eq!(b.take_bulbul("b", 2_000, 70_000, limits, 0), Answer::Spent);
    assert!(b.prefer_eleven(70_000, 0));
    b.settle("a", 70_000, 0, b.day);
    b.settle_bulbul(b.day, 70_000, 0, true, 1);
    assert!(b.prefer_eleven(70_000, 60_000));
    assert!(!b.prefer_eleven(70_000, 60_001));
    assert_eq!(b.take_bulbul("b", 70_000, 70_000, limits, 60_001), Answer::Yes);
}

#[test]
fn only_credit_rate_and_server_failures_can_change_the_opening_voice() {
    use edge::eleven::fallback;
    use sarvam::Error;
    assert!(fallback(&Error::NoCredit));
    assert!(fallback(&Error::Busy { retry_after: None }));
    assert!(fallback(&Error::Server { status: 503 }));
    assert!(!fallback(&Error::Key));
    assert!(!fallback(&Error::Refused { status: 400, message: "bad input".into() }));
}

#[tokio::test]
async fn a_refused_eleven_request_is_not_retried_and_the_player_gets_no_provider_details() {
    use edge::contract::Fail;
    use edge::eleven::{cast, speak};
    use edge::sound::Sound;
    use sarvam::mock::{Fault, Mock};
    let net = Mock::default();
    let voice = cast("bhubaneswar-auto", "od-IN").unwrap();
    let sound = Sound::for_ride("ନମସ୍କାର", "od-IN", &voice, false);
    let path = format!("/v1/text-to-speech/{}/stream?output_format=mp3_44100_128", voice.speaker);
    net.fault(&path, Fault::Status(429));
    let err = speak(&net, &sound, "dummy".into()).await.unwrap_err();
    assert_eq!(err.kind, Fail::Busy);
    assert_eq!(err.detail, None);
    let requests = net.calls("");
    assert_eq!(requests.len(), 1);
    assert_eq!(requests[0].url, format!("https://api.elevenlabs.io{path}"));
    let body: serde_json::Value = serde_json::from_slice(&requests[0].body).unwrap();
    assert_eq!(body["language_code"], "or");
    assert_eq!(body["text"], "ନମସ୍କାର");
}
