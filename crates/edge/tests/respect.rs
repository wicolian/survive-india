//! Street Stories: what the ear answers in a lesson, for a driver who is insulted and for a price. The mock writes what was said.

use edge::desk::Desk;
use edge::play::Street;
use edge::sound::Signer;
use engine::{Library, Tone};
use sarvam::mock::{speech, Mock};
use sarvam::Sarvam;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::LazyLock;
use strict_ear::Lang;

#[derive(Deserialize)]
struct Own {
    own: String,
}
#[derive(Deserialize)]
struct Lesson {
    id: String,
    lang: Lang,
    words: Vec<Own>,
    meant: Own,
    heard: Own,
}
#[derive(Deserialize)]
struct Bargain {
    low: u32,
    deal: u32,
    says: HashMap<String, Own>,
    offers: Vec<Own>,
}

/// The lessons as the page has them.
fn lessons() -> Vec<(Lesson, Bargain)> {
    let read = |s| serde_json::from_str::<Vec<Lesson>>(s).unwrap();
    let mut bargains: HashMap<String, Bargain> = serde_json::from_str(include_str!("../../../web/src/majestic/bargain.json")).unwrap();
    let all = read(include_str!("../../../web/src/site/literal/lines.json")).into_iter().chain(read(include_str!("../../../web/src/majestic/stalls.json")));
    all.filter_map(|l| bargains.remove(&l.id).map(|b| (l, b))).collect()
}

static LIBRARY: LazyLock<Library> = LazyLock::new(Library::built_in);

async fn answer(said: &str, line: &str, lang: Lang, lesson: Option<&str>) -> Value {
    let (sarvam, signer) = (Sarvam::new(Mock::default(), "k"), Signer::new("k"));
    let street = Street { desk: Desk::new(&sarvam, &LIBRARY), signer: &signer };
    let ear = street.desk.hear(&speech(said), line, lang).await.unwrap();
    serde_json::to_value(street.line_out(&ear.report, "en-IN", ear.ms, lesson).await).unwrap()
}

/// The page lets him rage at "angry" alone. So a word without respect, the wrong word of the lesson and a wrong price are not it.
#[tokio::test]
async fn an_insult_in_a_lesson_is_angry_and_a_wrong_word_never_is() {
    let (line, offer) = ("ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ", "ನೂರ ಐವತ್ತು ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ");
    for (said, line, tone, insult) in [
        ("ಕಳ್ಳ", line, json!("angry"), json!("thief")),
        ("ನೀನು ಕತ್ತೆ", offer, json!("angry"), json!("donkey")),
        ("ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ ಮೂರ್ಖ", line, json!("angry"), json!("fool")),
        ("ಲೋಫರ್ ನೂರು ರೂಪಾಯಿ", offer, json!("angry"), json!("beep")),
        ("ನೀನು ಯಾರು", line, json!("rude"), Value::Null),
        ("ಕ್ಷಮಿಸಿ ಅಣ್ಣ", "ಕ್ಷಮಿಸಿ ಅಣ್ಣ", json!("sorry"), Value::Null),
        ("ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ದೂರ ಇದೆ", line, Value::Null, Value::Null),
        ("ನೂರು ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ", offer, Value::Null, Value::Null),
        (line, line, Value::Null, Value::Null),
        // An insult inside a sorry is one more insult, on the step that waits for the sorry too.
        ("ಕ್ಷಮಿಸಿ ಅಣ್ಣ ಕತ್ತೆ", "ಕ್ಷಮಿಸಿ ಅಣ್ಣ", json!("angry"), json!("donkey")),
        ("ಕ್ಷಮಿಸಿ ಲೋಫರ್", "ಕ್ಷಮಿಸಿ ಅಣ್ಣ", json!("angry"), json!("beep")),
        // The step wins: here the insult is the word that the player has to say.
        ("ಕಳ್ಳ", "ಕಳ್ಳ", Value::Null, Value::Null),
    ] {
        let out = answer(said, line, Lang::Kn, Some("1")).await;
        assert_eq!((&out["tone"], &out["insult"]), (&tone, &insult), "{said:?} for {line:?}");
        let word = ["ಕಳ್ಳ", "ಕತ್ತೆ", "ಮೂರ್ಖ", "ಲೋಫರ್"].into_iter().find(|w| said.contains(w)).filter(|_| tone == "angry");
        if let Some(word) = word {
            let text = out.to_string();
            assert!(!text.contains(word) && !text.contains(&strict_ear::roman_as_people_write(word, Lang::Kn)), "the answer says {word}: {text}");
        }
    }
}

/// A visitor swears in English, and the ear writes it in the letters of the street. The first line is a real answer of the ear.
#[tokio::test]
async fn an_english_insult_in_the_letters_of_the_street_is_angry() {
    let line = "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ";
    for said in ["ಹೇ, ಯು ಸಕ್.", "ಯು ಆರ್ ಸ್ಟುಪಿಡ್", "you suck"] {
        let out = answer(said, line, Lang::Kn, Some("1")).await;
        assert_eq!((&out["tone"], &out["insult"]), (&json!("angry"), &json!("beep")), "{said:?}");
    }
    // Talk in English is not an insult.
    for said in ["ಹೇ, ಯು ಕ್ಯಾನ್ ಗೋ", "ಯು ಆರ್ ಗುಡ್", "how are you"] {
        assert_eq!(answer(said, line, Lang::Kn, Some("1")).await["tone"], Value::Null, "{said:?}");
    }
}

/// Nobody can list every insult. The model reads a line that is not the line of the step, and never a try at that line.
#[tokio::test]
async fn the_model_finds_an_insult_that_no_list_has_and_never_judges_a_try() {
    let line = "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ";
    for (said, says, tone) in [
        ("ಯು ಆರ್ ಎ ಕ್ರುಕ್", "true", json!("angry")),
        ("ಹಲೋ ಗೈಸ್", "false", Value::Null),
        ("ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ದೂರ ಇದೆ", "true", Value::Null),
    ] {
        let (sarvam, signer) = (Sarvam::new(Mock::default().chat(move |_| format!("{{\"insult\": {says}}}")), "k"), Signer::new("k"));
        let street = Street { desk: Desk::new(&sarvam, &LIBRARY), signer: &signer };
        let ear = street.desk.hear(&speech(said), line, Lang::Kn).await.unwrap();
        let out = serde_json::to_value(street.line_out(&ear.report, "en-IN", ear.ms, Some("1")).await).unwrap();
        assert_eq!(out["tone"], tone, "{said:?}");
        assert!(tone.is_null() || !out.to_string().contains("ಕ್ರುಕ್"), "{out}");
    }
}

/// POST /v1/ear is for everybody. Who does not ask for a lesson gets every word that was heard, and every listen.
#[tokio::test]
async fn without_the_field_the_ear_hides_nothing_and_judges_nobody() {
    let line = "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ";
    for (said, word) in [("ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ ಮೂರ್ಖ", "ಮೂರ್ಖ"), ("ಲೋಫರ್ ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ", "ಲೋಫರ್"), ("ಕ್ಷಮಿಸಿ ಅಣ್ಣ", "ಕ್ಷಮಿಸಿ")] {
        for field in [None, Some("0"), Some("yes")] {
            let out = answer(said, line, Lang::Kn, field).await;
            assert!(out.get("tone").is_none() && out.get("insult").is_none(), "{field:?}: {out}");
            assert_eq!((&out["heard"], &out["plain"]), (&json!(said), &json!(said)), "{field:?}");
            assert!(out["listens"].as_array().is_some_and(|l| l.iter().any(|l| l.to_string().contains(word))), "{field:?}: {out}");
            assert!(!out.to_string().contains("****"), "{field:?}: {out}");
        }
    }
}

/// "I will give 220" holds all the words of "I will give 200". So the page gets the whole price that was said, and compares that.
#[tokio::test]
async fn the_answer_has_the_whole_price_that_was_said() {
    let mut tried = 0;
    for (lesson, bargain) in lessons() {
        for (offer, price) in bargain.offers.iter().zip([bargain.low, bargain.deal]) {
            let numbers = LIBRARY.numbers(lesson.lang).unwrap();
            let way = numbers.say(price).unwrap();
            assert!(offer.own.contains(way), "{}: {way:?} is not in {:?}", lesson.id, offer.own);
            for said in [price, price + 10, price + 20, price - 10, price * 10] {
                for way_now in [Some(format!("{said}")), numbers.say(said).map(String::from)].into_iter().flatten() {
                    let line = offer.own.replace(way, &way_now);
                    let out = answer(&line, &offer.own, lesson.lang, Some("1")).await;
                    assert_eq!(out["prices"], json!([said]), "{}: {line:?} for {:?}", lesson.id, offer.own);
                    tried += 1;
                }
            }
            // More words, and no more numbers.
            let kind = &LIBRARY.manners[&lesson.lang].polite[0].native;
            let out = answer(&format!("{} {kind}", offer.own), &offer.own, lesson.lang, Some("1")).await;
            assert_eq!(out["prices"], json!([price]), "{}: {kind}", lesson.id);
        }
    }
    assert!(tried > 24 * 8, "{tried}");
}

/// All that a lesson or a ride gives the player to say, and the word that each one is mistaken for: nobody is thrown out for
/// doing what the page asks.
#[test]
fn no_line_that_we_give_and_no_near_word_of_it_is_an_insult() {
    let library = Library::built_in();
    assert!(library.problems.is_empty(), "{:?}", library.problems);
    let lessons = lessons();
    assert_eq!(lessons.len(), 12);
    let mut lines: Vec<(Lang, String)> = vec![];
    for (lesson, bargain) in lessons {
        let line = |word: &str| lesson.words.iter().map(|w| if w.own == lesson.meant.own { word } else { &w.own }).collect::<Vec<_>>().join(" ");
        let mut all = vec![line(&lesson.meant.own), line(&lesson.heard.own), lesson.meant.own.clone(), lesson.heard.own.clone()];
        all.extend(bargain.says.into_values().chain(bargain.offers).map(|l| l.own));
        lines.extend(all.into_iter().map(|text| (lesson.lang, text)));
    }
    for scene in &library.scenes {
        for hint in &scene.hints {
            lines.push((scene.lang, hint.text.clone()));
            lines.extend(hint.mixed.clone().map(|text| (scene.lang, text)));
            lines.extend(scene.traps.iter().filter(|t| hint.text.contains(&t.meant)).map(|t| (scene.lang, hint.text.replace(&t.meant, &t.heard))));
        }
    }
    assert!(lines.len() > 200, "{}", lines.len());
    for (lang, text) in lines {
        // With no line to compare to, only the lists speak.
        assert_ne!(library.tone_in_lesson(&text, "", lang).map(|t| t.tone), Some(Tone::Angry), "{lang:?}: {text}");
    }
}
