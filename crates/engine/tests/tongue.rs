use engine::{Library, Tongue};
use strict_ear::Lang;
use Tongue::{Other, Plain, Street};

/// English, as speech-to-text writes it on each street: the driver must not say "you speak Kannada" to it.
#[test]
fn english_in_the_letters_of_the_street_is_not_the_language_of_the_street() {
    let library = Library::built_in();
    for (lang, said) in [
        (Lang::Kn, "200 ಇಸ್ ಟೂ ಮಚ್ ಬ್ರದರ್. ಐ ಆಮ್ ಎ ಪೂರ್ ಸ್ಟೂಡೆಂಟ್. ಪ್ಲೀಸ್, 150."),
        (Lang::Kn, "ವಿಲ್ ಯು ಕಮ್ ಫಾರ್ 160 ರುಪೀಸ್"),
        (Lang::Kn, "Will you come for 160 rupees?"),
        (Lang::Hi, "150 रुपीज़ इज़ ऑल आई हैव ब्रदर"),
        (Lang::Hi, "विल यू कम फॉर 150 रुपीज़"),
        (Lang::Ta, "வில் யூ கம் ஃபார் 150 ருபீஸ்"),
        (Lang::Te, "200 ఇస్ టూ మచ్, ప్లీజ్ 150"),
        (Lang::Ml, "വിൽ യു കം ഫോർ 150 റുപ്പീസ്"),
        (Lang::Mr, "आय कॅन गिव्ह ओन्ली 150 रुपीज"),
        (Lang::Bn, "আই ক্যান গিভ অনলি 150 রুপিস"),
        (Lang::Gu, "વિલ યુ કમ ફોર 150 રૂપીઝ"),
        (Lang::Pa, "ਵਿਲ ਯੂ ਕਮ ਫਾਰ 150 ਰੁਪੀਜ਼"),
        (Lang::Od, "ଆଇ କ୍ୟାନ୍ ଗିଭ୍ ଓନଲି 150 ରୁପିଜ୍"),
    ] {
        let scene = library.scenes.iter().find(|s| s.lang == lang).unwrap();
        assert_eq!(library.tongue(scene, said), Other, "{said}");
    }
    let hindi = "ಭಯ್ಯಾ, ಥೋಡಾ ಕಮ್ ಕರೋ";
    assert_eq!(library.tongue(library.scene("bengaluru-auto").unwrap(), hindi), Other);
}

/// Nobody who tries is told to speak the language, also not with English words in between.
#[test]
fn a_line_of_the_street_is_never_taken_for_english() {
    let library = Library::built_in();
    for scene in &library.scenes {
        let numbers = library.numbers(scene.lang).unwrap();
        for hint in &scene.hints {
            for text in [Some(&hint.text), hint.mixed.as_ref()].into_iter().flatten() {
                let said = text.replace(engine::OFFER, numbers.say(150).unwrap());
                assert_eq!(library.tongue(scene, &said), Street, "{} {said}", scene.id);
            }
        }
    }
    let scene = library.scene("bengaluru-auto").unwrap();
    for (said, is) in [
        ("ಅಣ್ಣ, ವಿಲ್ ಯು ಕಮ್ ಫಾರ್ 150", Street),
        ("150 ರೂಪಾಯಿ ಲಾಸ್ಟ್ ಪ್ರೈಸ್ ಅಣ್ಣ", Street),
        // The words are new to our lists: no praise, and no joke either.
        ("ನೂರೈವತ್ತಕ್ಕೆ ಬಂದ್ಬಿಡಿ", Plain),
        ("150", Plain),
        ("ಓಕೆ, ನೂರ ಐವತ್ತು ರೂಪಾಯಿ", Plain),
        ("Majestic", Plain),
    ] {
        assert_eq!(library.tongue(scene, said), is, "{said}");
    }
    let delhi = library.scene("delhi-auto").unwrap();
    for said in ["भाई, कम करो", "इस में दो लोग हैं", "माँ आई है", "तू दे दे"] {
        assert_ne!(library.tongue(delhi, said), Other, "{said}");
    }
}

/// The sentences of our word pairs, in all ten languages. The lists above were not made from them.
#[test]
fn ordinary_sentences_are_not_called_another_language() {
    let library = Library::built_in();
    let (mut all, mut wrong) = (0, vec![]);
    for scene in library.scenes.iter().filter(|s| !["bengaluru-flowers", "bengaluru-fruit"].contains(&s.id.as_str())) {
        let lang = serde_json::to_value(scene.lang).unwrap();
        let path = format!("{}/../../content/pairs/{}.json", env!("CARGO_MANIFEST_DIR"), lang.as_str().unwrap());
        let file: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
        for said in file["pairs"].as_array().unwrap().iter().flat_map(|p| [&p["aCarrier"], &p["bCarrier"]]) {
            all += 1;
            wrong.extend(Some(said.to_string()).filter(|s| library.tongue(scene, s) == Other));
        }
    }
    assert!(all > 1000 && wrong.len() <= 1, "{} of {all}: {wrong:?}", wrong.len());
}

/// Hindi questions written in Kannada letters still need the invitation to try Kannada.
#[test]
fn a_hindi_question_is_recognised_even_when_the_topic_is_new() {
    let library = Library::built_in();
    let scene = library.scene("bengaluru-auto").unwrap();
    for said in ["ಆಪ್ ಕಾ ನಾಮ್ ಕ್ಯಾ ಹೈ?", "ಕ್ಯಾ ಆಪ್ ಸಮೋಸಾ ಖಾತೇ ಹೈ?"] {
        assert_eq!(library.tongue(scene, said), Other, "{said}");
        assert!(!library.in_english(scene, said));
    }
}
