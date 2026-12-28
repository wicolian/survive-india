//! Street Stories: a driver who is insulted in a lesson, through the ear and its answer. The mock writes what was said.

use edge::desk::Desk;
use edge::play::Street;
use edge::sound::Signer;
use engine::{Library, Tone};
use sarvam::mock::{speech, Mock};
use sarvam::Sarvam;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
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

async fn answer(said: &str, line: &str, lang: Lang, lesson: Option<&str>) -> Value {
    let (sarvam, library, signer) = (Sarvam::new(Mock::default(), "k"), Library::built_in(), Signer::new("k"));
    let street = Street { desk: Desk::new(&sarvam, &library), signer: &signer };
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
