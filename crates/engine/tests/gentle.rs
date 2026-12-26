//! A language where real people did not yet prove the ear: it asks, it never blames at the first hearing.

use engine::*;
use strict_ear::*;

fn library() -> Library {
    let scenes = [("bengaluru-auto", include_str!("fixtures/bengaluru-auto.json"))];
    Library::read(&scenes, &[("kn-IN", include_str!("fixtures/kn-IN.json"))], &[], &[])
}

/// Words that the whole line heard wrong too: in a strict language they count at once.
fn slips(words: &[&str]) -> Report {
    let clean = WordReport {
        meant: "ಬನ್ನಿ".into(), heard: "ಬನ್ನಿ".into(), verdict: Verdict::Ok, start: 0.0, end: 0.0, slip: None, aksharas: vec![], proof: None,
    };
    let slip = |w: &&str| WordReport {
        meant: w.to_string(), heard: "ಅನ".into(), verdict: Verdict::Slip,
        slip: Some(Slip { kind: SlipKind::Length, at: vec![0], rival: true }), proof: Some(Proof::Together), ..clean.clone()
    };
    let words: Vec<WordReport> = words.iter().map(slip).chain([clean.clone()]).collect();
    serde_json::from_value(serde_json::json!({"lang": Lang::Kn, "meant": "", "heard": "", "score": 0, "words": words})).unwrap()
}

fn less() -> Said {
    Said { act: Act::Less, place: Place::None, offer: None, doubt: false }
}

#[test]
fn a_gentle_play_asks_twice_at_most_and_then_a_doubt_passes_without_blame() {
    let lib = library();
    let s = &lib.scenes[0];
    let mut g = Game::start(s).0.gently(true);
    let mut asked = Vec::new();
    for word in ["ಒಂದು", "ಎರಡು", "ಮೂರು", "ನಾಲ್ಕು"] {
        g.step(s, &less(), Some(&gentle(slips(&[word]))));
        if let Some(w) = g.asking() {
            asked.push(w.to_string());
            // The player speaks on, and does not answer the question.
        }
    }
    assert_eq!(asked, ["ಒಂದು", "ಎರಡು"]);
    assert_eq!(g.not_sure, ["ಒಂದು", "ಎರಡು", "ಮೂರು", "ನಾಲ್ಕು"]);
    // Nothing was blamed: a slip that counts can be repaired in a drill, and these cannot.
    assert!(!g.drilled("ಮೂರು", true) && g.fixed.is_empty());
    assert!(!g.not_sure.iter().any(|w| w == "ಮೂರು"), "said right in a drill: now we are sure");
}

#[test]
fn the_second_try_decides_and_a_strict_language_does_not_wait_for_it() {
    let lib = library();
    let s = &lib.scenes[0];
    let line = slips(&["ಒಂದು"]);
    let mut strict = Game::start(s).0;
    strict.step(s, &less(), Some(&line));
    assert!(strict.asking().is_none() && strict.drilled("ಒಂದು", true), "it counted at once");

    // One word said alone is the second try, so the rule of the first hearing leaves it as it is.
    let mut again = slips(&["ಒಂದು"]);
    again.words.truncate(1);
    let again = gentle(again);
    let right = { let mut r = again.clone(); (r.words[0].verdict, r.words[0].slip) = (Verdict::Ok, None); r };
    for (second, how, counts, open) in [(Some(&again), Asked::Confirmed, true, 0), (Some(&right), Asked::Cleared, false, 0), (None, Asked::Cleared, false, 1)] {
        let mut g = Game::start(s).0.gently(true);
        g.step(s, &less(), Some(&gentle(line.clone())));
        assert_eq!(g.asking(), Some("ಒಂದು"));
        assert_eq!(g.settle(s, second).unwrap().0, how);
        assert_eq!((g.not_sure.len(), g.drilled("ಒಂದು", true)), (open, counts), "{how:?}");
    }
}

#[test]
fn only_a_language_that_passed_the_test_with_people_is_strict() {
    let file = r#"{"ear": "x", "languages": {"kn-IN": {"state": "strict"}, "hi-IN": {"state": "gentle", "measured": true}}}"#;
    let strict = |lib: Library| [Lang::Kn, Lang::Hi, Lang::Od].map(|l| lib.strict(l));
    assert_eq!(strict(library().with_proof(Some(file))), [true, false, false]);
    assert_eq!(strict(library().with_proof(Some(&file.replace("strict", "gentle")))), [false; 3], "the proof can take it back");
    let broken = library().with_proof(Some("{"));
    assert!(!broken.problems.is_empty());
    assert_eq!(strict(broken), [true, false, false]);
    // The file that the proof worker writes has the shape that we read.
    let own = Library::built_in();
    assert!(!own.problems.iter().any(|p| p.starts_with("languages.json")), "{:?}", own.problems);
}

#[test]
fn a_doubt_in_a_rude_line_is_on_the_end_card_too() {
    let lib = library();
    let s = &lib.scenes[0];
    let mut g = Game::start(s).0.gently(true);
    g.step_in_tone(s, &less(), Some(&gentle(slips(&["ಒಂದು"]))), Tone::Rude);
    // The character is busy with the rude word, so nobody asks.
    assert_eq!((g.asking(), g.not_sure.as_slice()), (None, ["ಒಂದು".to_string()].as_slice()));
}

/// Of 60 right Tamil words said alone, 16 came back as the near word. Who said the word right in the line must not see the
/// lizard for that, and is not stopped at all for a word that the street cannot show.
#[test]
fn a_word_that_was_right_in_the_line_is_never_blamed_for_a_second_try_alone() {
    let lib = library();
    let s = &lib.scenes[0];
    let said_as = |word: &str, heard: &str, line: &str| {
        let mut r = slips(&[word]);
        (r.words[0].heard, r.heard) = (heard.into(), line.into());
        r
    };
    for (line, end) in [("ನಮ್ಮ ಹಳ್ಳಿ, ದೂರ", Asked::Cleared), ("ನಮ್ಮ ಹಲ್ಲಿ, ದೂರ", Asked::Confirmed)] {
        let mut g = Game::start(s).0.gently(true);
        g.step(s, &less(), Some(&gentle(said_as("ಹಳ್ಳಿ", "ಹಲ್ಲಿ", line))));
        assert_eq!(g.asking(), Some("ಹಳ್ಳಿ"), "{line}");
        let mut again = said_as("ಹಳ್ಳಿ", "ಹಲ್ಲಿ", "ಹಲ್ಲಿ");
        again.words.truncate(1);
        let (how, turn) = g.settle(s, Some(&again)).unwrap();
        assert_eq!((how, turn.unwrap().mv == Move::Misheard), (end, end == Asked::Confirmed), "{line}");
        assert_eq!(g.not_sure.is_empty(), end == Asked::Confirmed, "what nobody can tell is on the end card");
    }
    let mut g = Game::start(s).0.gently(true);
    g.step(s, &less(), Some(&gentle(said_as("ಒಂದು", "ಅಂದು", "ಒಂದು ಬನ್ನಿ"))));
    assert_eq!((g.asking(), g.not_sure.as_slice()), (None, ["ಒಂದು".to_string()].as_slice()));
}
