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
        assert_eq!(library.tongue(scene, said), Some(Other), "{said}");
    }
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
                assert_eq!(library.tongue(scene, &said), Some(Street), "{} {said}", scene.id);
            }
        }
    }
    let scene = library.scene("bengaluru-auto").unwrap();
    for (said, is) in [
        ("ಅಣ್ಣ, ವಿಲ್ ಯು ಕಮ್ ಫಾರ್ 150", Some(Street)),
        ("150 ರೂಪಾಯಿ ಲಾಸ್ಟ್ ಪ್ರೈಸ್ ಅಣ್ಣ", Some(Street)),
        // The words are new to our lists: the model has to say it.
        ("ದುಡ್ಡಿಲ್ಲ ಸ್ವಾಮಿ", None),
        ("150", Some(Plain)),
        ("ಓಕೆ, ನೂರ ಐವತ್ತು ರೂಪಾಯಿ", Some(Plain)),
        ("Majestic", Some(Plain)),
    ] {
        assert_eq!(library.tongue(scene, said), is, "{said}");
    }
    let delhi = library.scene("delhi-auto").unwrap();
    for said in ["भाई, कम करो", "इस में दो लोग हैं", "माँ आई है", "तू दे दे"] {
        assert_ne!(library.tongue(delhi, said), Some(Other), "{said}");
    }
}
