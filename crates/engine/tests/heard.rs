//! The languages that Sarvam hears and does not speak: what was heard is shown, and nobody is blamed.

use engine::{compare_in, compare_plain, HeardWord, Library, NotCompared, State};

fn states(meant: &str, heard: &str) -> Vec<(State, Option<NotCompared>)> {
    compare_plain(meant, heard).0.into_iter().map(|w| (w.state, w.why)).collect()
}

const SAME: (State, Option<NotCompared>) = (State::Same, None);
const ELSE: (State, Option<NotCompared>) = (State::Else, None);
const DIGITS: (State, Option<NotCompared>) = (State::NotCompared, Some(NotCompared::Digits));
const SCRIPT: (State, Option<NotCompared>) = (State::NotCompared, Some(NotCompared::Script));

/// Each of these lines came from Saaras or from content/gentle, or is one mark away from it.
#[test]
fn another_mark_or_another_shape_of_a_letter_is_the_same_word_and_another_letter_is_not() {
    for (why, meant, heard, want) in [
        ("the marks of Manipuri, Hindi and Urdu", "ꯋꯥꯠ꯫ आपका_नाम। شکریہ۔ ہاں،", "ꯋꯥꯠ, आपका नाम شکریہ ہاں", vec![SAME; 5]),
        ("a joiner that nobody sees", "क्\u{200d}या \u{feff}है", "क्या है", vec![SAME; 2]),
        ("one letter, or a letter and a dot below it", "\u{958}लम", "क\u{93c}लम", vec![SAME]),
        ("the same for the dot letters of Assamese, both ways", "স\u{9ae}\u{9df} বা\u{9a1}\u{9bc}ি আষা\u{9dd}", "স\u{9ae}\u{9af}\u{9bc} বা\u{9dc}ি আষা\u{9a2}\u{9bc}", vec![SAME; 3]),
        ("the apostrophe inside a word of Assamese and Bodo", "ক'ত ल'", "কত ल", vec![SAME; 2]),
        ("the vowel marks of Kashmiri", "اَسہِ چھُ", "اسہ چھ", vec![SAME; 2]),
        ("two shapes of yeh, kaf and heh", "يہ كتنے كا هے", "یہ کتنے کا ہے", vec![SAME; 4]),
        ("a breathed letter is another letter", "تتھ", "تتہ", vec![ELSE]),
        ("a madda is not a vowel mark", "آم", "ام", vec![ELSE]),
        ("Dogri that came back as Hindi", "होर केह्", "और केह्", vec![ELSE, SAME]),
    ] {
        assert_eq!(states(meant, heard), want, "{why}");
    }
}

/// Saaras, the books and a speaker spell many of these words in two ways. Most rows are what it wrote for a real person.
#[test]
fn two_spellings_of_one_sound_are_the_same_word_where_the_ear_knows_the_sounds() {
    for (lang, meant, heard, want) in [
        ("as-IN", "ধৰ্ম পৰ্য্যটনৰ", "ধর্ম পৰ্যটনৰ", vec![SAME; 2]),
        ("doi-IN", "जगह् रिजर्वेशन", "जगह रिज़र्वेशन", vec![SAME; 2]),
        ("kok-IN", "वेदान्त आमि", "वेदांत आमी", vec![SAME; 2]),
        ("mai-IN", "केन्द्र थीक", "केंद्र थिक", vec![SAME; 2]),
        ("ne-IN", "घन्टाको पोशाक", "घण्टाको पोसाक", vec![SAME; 2]),
        ("sa-IN", "पातकं", "पातकम्", vec![SAME]),
        ("sd-IN", "क़ानून", "कानून", vec![SAME]),
        ("brx-IN", "बार", "खार", vec![ELSE]),
        ("ne-IN", "किन", "कुन", vec![ELSE]),
        ("kok-IN, a whole sound more", "तया", "वयता", vec![ELSE]),
        ("ne-IN", "दुई घन्टा", "2 घण्टा", vec![DIGITS, SAME]),
        ("ne-IN", "बस", "bas", vec![SCRIPT]),
        ("ur-IN, which the ear does not know", "ساتھ", "سات", vec![ELSE]),
    ] {
        let got: Vec<_> = compare_in(&lang[..lang.find(',').unwrap_or(lang.len())], meant, heard).0.into_iter().map(|w| (w.state, w.why)).collect();
        assert_eq!(got, want, "{lang}: {meant}, {heard}");
    }
}

#[test]
fn a_number_in_digits_and_a_word_in_another_script_are_never_called_something_else() {
    // Santali: "pun ṭaka" with 134 for four words. Nobody can say which word the digits stand for.
    assert_eq!(states("ᱨᱮ ᱢᱤᱫ ᱥᱟᱭ ᱯᱩᱱ ᱴᱟᱠᱟ", "ᱨᱮ 134 ᱴᱟᱠᱟ"), [SAME, DIGITS, DIGITS, DIGITS, SAME]);
    assert_eq!(states("जाना इक बारी", "जाना १ वारी"), [SAME, DIGITS, DIGITS]);
    // English that a Manipuri speaker said came back in Latin letters.
    assert_eq!(states("ꯋꯥꯠ ꯑꯗꯔ ꯁꯤꯇꯤꯁ", "What other cities"), [SCRIPT; 3]);
    // One number in a line hides only its own place.
    assert_eq!(states("इक गल्ल होर ऐ", "1 गल्ल और ऐ"), [DIGITS, SAME, ELSE, SAME]);
}

#[test]
fn a_word_that_was_not_written_and_one_that_was_added_are_both_shown() {
    let (words, added) = compare_plain("मिगी पानी देओ", "अच्छा, मिगी देओ!");
    let gone = HeardWord { meant: "पानी".into(), state: State::Else, heard: None, why: None };
    assert_eq!((words.len(), &words[1], words[2].heard.as_deref()), (3, &gone, Some("देओ")));
    assert_eq!(added, ["अच्छा"]);
}

/// The app shows the number next to every answer, so a language without one must not get to the app.
#[test]
fn every_language_comes_with_its_phrases_and_an_honest_number() {
    let lib = Library::built_in();
    assert_eq!(lib.heard.len(), 12, "{:?}", lib.problems);
    for l in &lib.heard {
        assert!(l.phrases.len() == 10 && !l.measured.is_empty(), "{}", l.lang);
        assert!(l.measured.windows(2).all(|m| m[0].word_error >= m[1].word_error), "{}: the worst first", l.lang);
        // Our own text must be the same as itself, in each script.
        for p in &l.phrases {
            assert!(states(&p.text, &p.text).iter().all(|s| *s == SAME), "{} {}", l.lang, p.id);
        }
    }
    let file = r#"{"lang": "xx-IN", "name": "X", "script": "", "direction": "ltr", "font": "", "phrases": []}"#;
    let doubt = r#"{"sets": [{"lang": "xx-IN", "title": "", "url": "", "licence": "", "speech": "", "clips": 3, "reference_words": 9, "word_error": null}]}"#;
    let lib = Library::default().with_heard(&[("xx-IN", file)], Some(doubt));
    assert!(lib.heard.is_empty() && lib.problems.iter().any(|p| p.contains("nobody measured it")), "{:?}", lib.problems);
}

/// Few people can read Ol Chiki or Meetei Mayek. This is the answer of GET /v1/phrases, as the app gets it.
#[test]
fn a_person_who_cannot_read_the_letters_gets_each_phrase_word_for_word_in_plain_ones() {
    let answer = serde_json::to_value(&Library::built_in().heard).unwrap();
    let phrases: Vec<_> = answer.as_array().unwrap().iter().flat_map(|l| l["phrases"].as_array().unwrap()).collect();
    assert_eq!(phrases.len(), 120);
    for p in phrases {
        let words = |key: &str| p[key].as_str().unwrap_or("").split_whitespace().count();
        assert!(words("roman") > 0 && words("roman") == words("text"), "{p}");
    }
}
