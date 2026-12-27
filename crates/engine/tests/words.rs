//! What the player's words are allowed to mean, and what the character is allowed to say.

use engine::*;
use strict_ear::Lang;

fn library() -> Library {
    let scenes = [("bengaluru-auto", include_str!("fixtures/bengaluru-auto.json"))];
    Library::read(&scenes, &[("kn-IN", include_str!("fixtures/kn-IN.json"))], &[], &[])
}

fn read(act: Act, offer: Option<u32>, off: Option<u32>) -> Reading {
    Reading { act, place: Place::None, offer, off }
}

/// The price on the table is 220. The model's reading is wrong on purpose in many rows: Rust must hold the line.
#[test]
fn a_wrong_reading_never_spends_the_players_money() {
    let lib = library();
    let (s, n) = (&lib.scenes[0], lib.numbers(lib.scenes[0].lang).unwrap());
    let table = [
        // A refusal is not a yes, whatever the model says.
        ("220 ಕೊಡಲ್ಲ", Some(read(Act::Yes, None, None)), Act::No, None),
        ("220 ಕೊಡಲ್ಲ", Some(read(Act::Offer, Some(220), None)), Act::No, None),
        ("ಇನ್ನೂರ ಇಪ್ಪತ್ತು ಆಗಲ್ಲ", Some(read(Act::Yes, None, None)), Act::No, None),
        ("I will not pay 220", Some(read(Act::Offer, Some(220), None)), Act::No, None),
        ("I won’t pay 220", None, Act::No, None),
        ("220 ಬೇಡ", None, Act::No, None),
        // A discount is not a bid.
        ("50 ಕಡಿಮೆ ಮಾಡಿ", Some(read(Act::Offer, Some(50), None)), Act::Offer, Some(170)),
        ("50 ರೂಪಾಯಿ ಕಡಿಮೆ ಮಾಡಿ", None, Act::Offer, Some(170)),
        ("ಕಡಿಮೆ ಮಾಡಿ 50", Some(read(Act::Offer, Some(50), None)), Act::Less, None),
        ("50 ಕಡಿಮೆ, ಸರಿ", Some(read(Act::Yes, None, None)), Act::Less, None),
        ("180 ಕ್ಕಿಂತ ಕಡಿಮೆ", Some(read(Act::Less, None, Some(180))), Act::Less, None),
        // The model made a number up.
        ("ಸ್ವಲ್ಪ ನೋಡಿ", Some(read(Act::Offer, Some(220), None)), Act::Other, None),
        // "Okay, 180" is a bid.
        ("ಸರಿ 180", Some(read(Act::Yes, None, None)), Act::Offer, Some(180)),
        // Plain ones go through.
        ("ಸರಿ, ಹೋಗೋಣ", Some(read(Act::Yes, None, None)), Act::Yes, None),
        ("ಸರಿ, ಹೋಗೋಣ", None, Act::Yes, None),
        ("ನೂರ ಎಂಬತ್ತು ಕೊಡ್ತೀನಿ", None, Act::Offer, Some(180)),
        ("ಎಲ್ಲಾ ಸರಿ", None, Act::Yes, None),
        ("ನೂರ ಎಂಬತ್ತೈದು ರೂಪಾಯಿ", None, Act::Offer, Some(185)),
        ("ಬೇರೆ ಆಟೋ ನೋಡ್ತೀನಿ", None, Act::Leave, None),
        ("   ", Some(read(Act::Yes, None, None)), Act::Unclear, None),
    ];
    for (line, reading, act, offer) in table {
        let got = understand(reading.as_ref(), line, s, n, 220);
        assert_eq!((got.act, got.offer), (act, offer), "{line} read as {reading:?}");
    }
    // "No, I will give 180": a bid, but not one that closes the deal by itself.
    let got = understand(Some(&read(Act::Offer, Some(180), None)), "ಇಲ್ಲ, 180 ಕೊಡ್ತೀನಿ", s, n, 220);
    assert!(got.act == Act::Offer && got.doubt);
}

#[test]
fn a_hint_that_was_read_well_needs_no_model_and_a_changed_one_does() {
    let lib = library();
    let (s, n) = (&lib.scenes[0], lib.numbers(lib.scenes[0].lang).unwrap());
    let hint = |id: &str| s.hints.iter().find(|h| h.id == id).unwrap();
    let act = |id, offer, clear, line| from_hint(hint(id), offer, clear, line, s, n).map(|x| (x.act, x.offer));
    assert_eq!(act("want-1", None, 1.0, "ಮೆಜೆಸ್ಟಿಕ್ಗೆ ಹೋಗ್ಬೇಕು"), Some((Act::Want, None)));
    assert_eq!(act("want-1", None, 0.6, "ಜಯನಗರ ಹೋಗ್ಬೇಕು"), None);
    assert_eq!(act("offer-1", Some(160), 1.0, "160 ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ"), Some((Act::Offer, Some(160))));
    // Their own price in our line.
    assert_eq!(act("offer-1", Some(160), 0.8, "190 ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ"), Some((Act::Offer, Some(190))));
    assert_eq!(act("yes-1", None, 1.0, "ಸರಿ ಹೋಗೋಣ"), Some((Act::Yes, None)));
    assert_eq!(act("yes-1", None, 0.5, "ಸರಿ ಹೋಗಲ್ಲ"), None);
    assert_eq!(act("yes-1", None, 0.3, "ಸರಿ ಹೋಗೋಣ"), None);
}

#[test]
fn the_model_may_word_a_move_but_not_change_it() {
    let lib = library();
    let n = lib.numbers(lib.scenes[0].lang).unwrap();
    let lang = lib.scenes[0].lang;
    let check = |t: &str, mv| voice::check(t, mv, lang, n);
    assert_eq!(check("ಅಣ್ಣ, {price} ರೂಪಾಯಿ ಕೊಡಿ", Move::Counter), Ok(()));
    for (text, mv, why) in [
        ("ಅಣ್ಣ, 100 ರೂಪಾಯಿ ಕೊಡಿ", Move::Counter, voice::Refused::Number),
        ("{price} ಅಲ್ಲ, ನೂರು ಕೊಡಿ", Move::Counter, voice::Refused::Number),
        ("ಸರಿ, {price} ಕೊಡಿ", Move::Unclear, voice::Refused::Number),
        ("Okay brother, {price} only", Move::Counter, voice::Refused::Script),
        ("*ನಗುತ್ತಾ* ಬನ್ನಿ", Move::Greet, voice::Refused::Marks),
        ("", Move::Greet, voice::Refused::Length),
    ] {
        assert_eq!(check(text, mv), Err(why), "{text}");
    }
    assert_eq!(check(&"ಬನ್ನಿ ".repeat(40), Move::Greet), Err(voice::Refused::Length));
}

/// What the 105B model wrote on 25 Dec 2026 when it forgot the price.
#[test]
fn a_price_that_the_model_forgot_is_added_and_its_own_number_is_not_hidden() {
    let lib = Library::built_in();
    let (hi, kn) = (lib.numbers(Lang::Hi).unwrap(), lib.numbers(Lang::Kn).unwrap());
    let (line, meaning) = voice::with_price("चलो जी, बैठ जाओ।", "Come on sir, sit down", Move::Agree, Lang::Hi, hi);
    assert_eq!((line.as_str(), meaning.as_str()), ("चलो जी, बैठ जाओ। {price} रुपये।", "Come on sir, sit down. ₹{price}."));
    assert_eq!(voice::check(&line, Move::Agree, Lang::Hi, hi), Ok(()));
    assert_eq!(voice::check_meaning(&meaning, Move::Agree), Ok(()));

    let (line, _) = voice::with_price("ಮಲ್ಲಿಗೆ ಹಾರ ಹತ್ತು ರೂಪಾಯಿ ಆಗುತ್ತೆ", "It will cost ten rupees", Move::Quote, Lang::Kn, kn);
    assert_eq!(voice::check(&line, Move::Quote, Lang::Kn, kn), Err(voice::Refused::Number), "a price of its own");
    let same = voice::with_price("ಬನ್ನಿ ಅಣ್ಣ", "Come, brother", Move::Nudge, Lang::Kn, kn);
    assert_eq!(same, ("ಬನ್ನಿ ಅಣ್ಣ".into(), "Come, brother".into()), "a move without a price stays without one");
}

/// Seen on staging: the meaning said "sixteen zero rupees" for 160. Digits were refused, and number words only in the line.
#[test]
fn a_price_in_words_is_found_in_every_language_and_our_own_lines_have_none() {
    assert!(voice::names_a_price("Oh, sixteen zero rupees is a good price sir. ₹{price}.", Lang::En));
    let lib = Library::built_in();
    for lang in [Lang::Kn, Lang::Hi, Lang::Ta, Lang::Te, Lang::Ml, Lang::Mr, Lang::Bn, Lang::Gu, Lang::Pa, Lang::Od] {
        let numbers = lib.numbers(lang).unwrap();
        for price in (10..=500).step_by(10) {
            let words = numbers.say(price).unwrap();
            // As the crate itself puts a price behind a line.
            let (line, _) = voice::with_price("-", "-", Move::Agree, lang, numbers);
            let in_rupees = |words: &str| line.replace("{price}", words);
            assert!(voice::names_a_price(&format!("{{price}}, {}", in_rupees(words)), lang), "{lang:?} {price}: {words}");
        }
    }
    for scene in &lib.scenes {
        for line in scene.lines.values().flatten() {
            let english = pick(&line.meaning, EN);
            assert!(!voice::names_a_price(&line.text, scene.lang), "{}: {}", scene.id, line.text);
            assert!(!voice::names_a_price(english, Lang::En), "{}: {english}", scene.id);
        }
    }
}

/// Seen live, two rides of two: after the repair Manju said the learner's line as his own, with the fare behind it.
#[test]
fn the_customers_own_line_is_no_answer_and_a_repeated_place_is() {
    let said = "ನಮ್ಮ ಹಳ್ಳಿ ಬಸ್ ಮೆಜೆಸ್ಟಿಕ್\u{200c}ನಲ್ಲಿ ಇದೆ, ಬೇಗ ಹೋಗೋಣ";
    assert!(voice::echoes("ನಮ್ಮ ಹಳ್ಳಿ ಬಸ್ ಮೆಜೆಸ್ಟಿಕ್ನಲ್ಲಿ ಇದೆ, ಬೇಗ ಹೋಗೋಣ. {price} ರೂಪಾಯಿ.", said));
    assert!(!voice::echoes("ಮೆಜೆಸ್ಟಿಕ್\u{200c}ನಲ್ಲಿ ಬಸ್ ಇದ್ಯಾ? ಬನ್ನಿ, {price} ರೂಪಾಯಿ ಆಗುತ್ತೆ.", said));
    let lib = Library::built_in();
    for scene in &lib.scenes {
        let hints: Vec<_> = scene.hints.iter().map(|h| h.text.as_str()).collect();
        for line in scene.lines.values().flatten() {
            assert!(!hints.iter().any(|h| voice::echoes(&line.text, h)), "{}: {}", scene.id, line.text);
        }
    }
}

#[test]
fn a_bad_content_file_is_named_and_the_others_still_play() {
    let good = include_str!("fixtures/bengaluru-auto.json");
    let numbers = [("kn-IN", include_str!("fixtures/kn-IN.json"))];
    let priced = good.replace("ಎಲ್ಲಿಗೆ ಹೋಗ್ಬೇಕು?", "220 ಆಗುತ್ತೆ").replace("\"bengaluru-auto\"", "\"bengaluru-x\"");
    let lib = Library::read(&[("bengaluru-auto", good), ("bengaluru-x", &priced), ("broken", "{")], &numbers, &[], &[]);
    assert_eq!(lib.scenes.len(), 1);
    assert!(lib.problems.iter().any(|p| p.contains("bengaluru-x: lines.AskWant[0]: a number is written")), "{:?}", lib.problems);
    assert!(lib.problems.iter().any(|p| p.starts_with("scenes/broken")));
    assert_eq!(lib.in_city("bengaluru", Some("auto")).unwrap().id, "bengaluru-auto");
}

/// What a person says for 150 in Hindi, and the tip for the letter that they lost.
#[test]
fn other_ways_to_say_a_price_are_understood_and_a_lost_letter_has_its_own_tip() {
    let lib = Library::built_in();
    let found = lib.numbers(Lang::Hi).unwrap().find("भैया, एक सौ पचास ले लो");
    assert_eq!(found.iter().map(|a| a.value).collect::<Vec<_>>(), [150]);

    assert!(lib.letter_tip(Lang::Kn, "en-IN", "ಳ್ಳಿ", "ಹಲ್ಲಿ").unwrap().contains("Curl"));
    assert_eq!(lib.letter_tip(Lang::Kn, "en-IN", "ಳಾ", "ಹಳ"), None, "the letter was right, the length was not");
}

/// The real files of the repo.
#[test]
fn every_content_file_is_good() {
    let lib = Library::built_in();
    assert!(lib.problems.is_empty(), "{:#?}", lib.problems);
}

/// After the ride the player says the word in a sentence that is new. A line of the ride is not new, and a sentence without the
/// word tells nothing. Both are left out, and the good ones stay.
#[test]
fn a_sentence_that_is_not_new_is_not_offered() {
    let lib = library();
    let hint = lib.scenes[0].hints.iter().find(|h| h.text.contains("ಹಳ್ಳಿ")).unwrap().text.clone();
    let row = |word: &str, text: &str| serde_json::json!({ "word": word, "text": text, "en": "A line" });
    let file = serde_json::json!({ "lang": "kn-IN", "lines": [row("ಹಳ್ಳಿ", &hint), row("ಬೇಗ", "ನಾಳೆ ಬನ್ನಿ"), row("ಹಾಲು", "ಹಾಲು ತುಂಬಾ ಬಿಸಿ ಇದೆ")] }).to_string();
    let lib = lib.with_again(&[("kn-IN", &file)]);
    let has = |word| lib.again(Lang::Kn, word).is_some();
    assert_eq!([has("ಹಳ್ಳಿ"), has("ಬೇಗ"), has("ಹಾಲು")], [false, false, true]);
    assert_eq!(lib.problems.len(), 2, "{:?}", lib.problems);
}

/// "One fifty okay?": people mix the price in, also where our own lines do not. 200 is on the table.
#[test]
fn a_price_in_english_is_a_bid_in_every_scene_with_and_without_the_model() {
    let lib = Library::built_in();
    let local = |lang| match lang {
        Lang::Kn => "ಒನ್ ಫಿಫ್ಟಿ ಓಕೆ?",
        Lang::Hi | Lang::Mr => "वन फिफ्टी ओके?",
        Lang::Ta => "ஒன் ஃபிஃப்டி ஓகே?",
        Lang::Te => "వన్ ఫిఫ్టీ ఓకే?",
        Lang::Ml => "വൺ ഫിഫ്റ്റി ഓക്കേ?",
        Lang::Bn => "ওয়ান ফিফটি ওকে?",
        Lang::Gu => "વન ફિફ્ટી ઓકે?",
        Lang::Pa => "ਵਨ ਫਿਫਟੀ ਓਕੇ?",
        Lang::Od => "ୱାନ ଫିଫ୍ଟି ଓକେ?",
        _ => unreachable!("no scene"),
    };
    assert_eq!(lib.scenes.len(), 12);
    for s in &lib.scenes {
        let n = lib.numbers(s.lang).unwrap();
        for line in ["one fifty okay?", "150 okay?", local(s.lang)] {
            // The model may take the "okay" for a yes to 200. That must not cost the player 50 rupees.
            for reading in [None, Some(read(Act::Offer, Some(150), None)), Some(read(Act::Yes, None, None))] {
                let got = understand(reading.as_ref(), line, s, n, 200);
                assert_eq!((got.act, got.offer), (Act::Offer, Some(150)), "{}: {line} read as {reading:?}", s.id);
            }
        }
    }
    // The refused price comes first and the bid after it, in two languages.
    let (s, n) = (&lib.scenes.iter().find(|s| s.id == "bengaluru-auto").unwrap(), lib.numbers(Lang::Kn).unwrap());
    let got = understand(Some(&read(Act::Offer, Some(150), None)), "ನೂರ ಎಂಬತ್ತು ಬೇಡ, ಒನ್ ಫಿಫ್ಟಿ", s, n, 200);
    assert_eq!((got.act, got.offer), (Act::Offer, Some(150)));
    let less = understand(None, "ಫಿಫ್ಟಿ ಕಡಿಮೆ ಮಾಡಿ", s, n, 200);
    assert_eq!((less.act, less.offer), (Act::Offer, Some(150)), "fifty less is no bid of 50");
}

/// The player says "one fifty", so the model may say it back. The price of the driver comes from Rust only.
#[test]
fn the_model_may_not_name_a_price_in_english_either() {
    let lib = Library::built_in();
    let n = lib.numbers(Lang::Kn).unwrap();
    assert_eq!(voice::check("ಒನ್ ಫಿಫ್ಟಿ ಆಗಲ್ಲ, {price} ರೂಪಾಯಿ ಕೊಡಿ", Move::Counter, Lang::Kn, n), Err(voice::Refused::Number));
}
