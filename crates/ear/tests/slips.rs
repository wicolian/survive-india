//! Real word pairs, one table for each language: the slip has the right name and
//! the right place, and a different spelling of the same sound is no slip.

use strict_ear::*;
use SlipKind::*;

fn check(lang: Lang, pairs: &[(&str, &str, SlipKind, &[u32])]) {
    for (meant, heard, kind, at) in pairs {
        let c = compare(meant, heard, lang);
        assert!(!c.same(), "{meant} and {heard} are two words");
        assert!(c.near(), "{meant} and {heard} are near: {c:?}");
        assert_eq!(c.slip(), Some((*kind, at.to_vec())), "{meant} said as {heard}");
        assert!(rivals(meant, lang).iter().any(|r| r.text == *heard), "{heard} is a rival of {meant}");
    }
}

#[test]
fn kannada() {
    check(Lang::Kn, &[
        ("ಹಳ್ಳಿ", "ಹಲ್ಲಿ", Retroflex, &[1]),
        ("ಇಲ್ಲಿ", "ಇಲಿ", Double, &[1]),
        ("ಬಾಳೆ", "ಬಾಲೆ", Retroflex, &[1]),
        ("ಮನೆ", "ಮಣೆ", Retroflex, &[1]),
        ("ಹಣ", "ಹನ", Retroflex, &[1]),
        ("ಕೊಡು", "ಕೊದು", Retroflex, &[1]),
        ("ಬೇಕು", "ಬೆಕು", Length, &[0]),
        ("ಹಾಕಿ", "ಹಕಿ", Length, &[0]),
        ("ಗಾಡಿ", "ಕಾಡಿ", Voicing, &[0]),
        ("ಧನ", "ದನ", Aspiration, &[0]),
        ("ಎಷ್ಟು", "ಎಸ್ಟು", Sibilant, &[1]),
    ]);
}

#[test]
fn hindi_and_marathi() {
    check(Lang::Hi, &[
        ("खाना", "काना", Aspiration, &[0]),
        ("डाल", "दाल", Retroflex, &[0]),
        ("दिन", "दीन", Length, &[0]),
        ("पता", "पत्ता", Double, &[1]),
        ("बाल", "भाल", Aspiration, &[0]),
        ("कम", "काम", Length, &[0]),
        ("ठीक", "थीक", Retroflex, &[0]),
    ]);
    check(Lang::Mr, &[
        ("बाळ", "बाल", Retroflex, &[1]),
        ("पाणी", "पानी", Retroflex, &[1]),
        ("घर", "गर", Aspiration, &[0]),
    ]);
}

#[test]
fn tamil_telugu_malayalam() {
    check(Lang::Ta, &[
        ("பள்ளி", "பல்லி", Retroflex, &[1]),
        ("பணம்", "பனம்", Retroflex, &[1]),
        ("வழி", "வளி", Retroflex, &[1]),
        ("படி", "பாடி", Length, &[0]),
        ("பட்டு", "படு", Double, &[1]),
    ]);
    check(Lang::Te, &[
        ("పాలు", "పలు", Length, &[0]),
        ("కళ్ళు", "కల్లు", Retroflex, &[1]),
        ("ఇల్లు", "ఇలు", Double, &[1]),
        ("భాష", "బాష", Aspiration, &[0]),
    ]);
    check(Lang::Ml, &[
        ("വെള്ളം", "വെല്ലം", Retroflex, &[1]),
        ("പന്നി", "പനി", Double, &[1]),
        ("കറി", "കരി", Other, &[1]),
        ("മഴ", "മള", Retroflex, &[1]),
    ]);
}

#[test]
fn bengali_gujarati_punjabi_odia() {
    check(Lang::Bn, &[
        ("ভালো", "বালো", Aspiration, &[0]),
        ("টাকা", "তাকা", Retroflex, &[0]),
    ]);
    check(Lang::Gu, &[
        ("મળ", "મલ", Retroflex, &[1]),
        ("ખાવું", "કાવું", Aspiration, &[0]),
        ("પાણી", "પાની", Retroflex, &[1]),
    ]);
    check(Lang::Pa, &[
        ("ਪੱਤਾ", "ਪਤਾ", Double, &[1]),
        ("ਪਾਣੀ", "ਪਾਨੀ", Retroflex, &[1]),
        ("ਖਾਣਾ", "ਕਾਣਾ", Aspiration, &[0]),
    ]);
    check(Lang::Od, &[
        ("ଭଲ", "ବଲ", Aspiration, &[0]),
        ("ଟଙ୍କା", "ତଙ୍କା", Retroflex, &[0]),
        ("ଭଳ", "ଭଲ", Retroflex, &[1]),
    ]);
}

/// Speech-to-text picks one spelling of many. None of these is a slip.
#[test]
fn another_spelling_of_the_same_sound_is_the_same_word() {
    let same = [
        (Lang::Kn, "ಸಂತೆ", "ಸನ್ತೆ"),
        (Lang::Kn, "ಬಸ್", "ಬಸ್ಸು"),
        (Lang::Kn, "ಎಷ್ಟು", "ಯೆಷ್ಟು"),
        // How people say it, and how speech-to-text writes it.
        (Lang::Kn, "ಹೋಗ್ಬೇಕು", "ಹೋಗಬೇಕು"),
        (Lang::Kn, "ಆಯ್ತು", "ಆಯಿತು"),
        (Lang::Hi, "हिंदी", "हिन्दी"),
        (Lang::Hi, "चाँद", "चांद"),
        (Lang::Hi, "गए", "गये"),
        (Lang::Hi, "बिलकुल", "बिल्कुल"),
        (Lang::Hi, "फ़ोन", "फोन"),
        (Lang::Ta, "பஸ்", "பச்"),
        (Lang::Ta, "ஒன்று", "ஒன்ரு"),
        // The sound that links a Tamil word to the next one.
        (Lang::Ta, "பள்ளி", "பள்ளிப்"),
        (Lang::Ml, "അവൻ", "അവന്"),
        (Lang::Bn, "ভাল", "ভালো"),
        (Lang::Bn, "শব", "সব"),
        (Lang::Bn, "বাড়ী", "বাড়ি"),
        (Lang::Mr, "किती", "कीती"),
        (Lang::Gu, "દિલ", "દીલ"),
        (Lang::Pa, "ਪੰਜਾਬ", "ਪਂਜਾਬ"),
        (Lang::Od, "ଶହ", "ସହ"),
        (Lang::Hi, "बस", "bus"),
        (Lang::Kn, "ಮೀಟರ್", "meter"),
    ];
    for (lang, a, b) in same {
        assert!(compare(a, b, lang).same(), "{a} and {b}: {:?}", compare(a, b, lang));
    }
}

#[test]
fn an_unrelated_word_is_not_a_near_word() {
    for (lang, a, b) in [
        (Lang::Kn, "ಹಳ್ಳಿ", "ದೂರ"),
        (Lang::Kn, "ನಮ್ಮ", "ತುಂಬಾ"),
        (Lang::Hi, "कहाँ", "बजे"),
        (Lang::Ta, "எங்கே", "வேண்டும்"),
        (Lang::Kn, "ಮೀಟರ್", "bus"),
    ] {
        let c = compare(a, b, lang);
        assert!(!c.same() && !c.near(), "{a} and {b}: {c:?}");
    }
}

#[test]
fn a_stretched_last_vowel_is_no_slip_but_a_stretched_first_one_is() {
    assert!(compare("ಅಣ್ಣ", "ಅಣ್ಣಾ", Lang::Kn).same());
    assert!(compare("ಬಾಳೆ", "ಬಾಳೇ", Lang::Kn).same());
    let c = compare("ಹಲ್ಲು", "ಹಾಲ್ಲು", Lang::Kn);
    assert!(c.near() && c.slip().unwrap().0 == SlipKind::Length, "{c:?}");
}

/// Before s, Hindi writes a nasal vowel as a dot or as n. A word that loses the nasal sound is still another word.
#[test]
fn hindi_writes_a_nasal_vowel_before_s_in_two_ways() {
    assert!(compare("इंसान", "इनसान", Lang::Hi).same());
    assert!(compare("इनसान", "इंसान", Lang::Hi).same());
    let c = compare("किनसे", "किसे", Lang::Hi);
    assert!(!c.same() && c.near(), "{c:?}");
}

/// Four voices said tomato right, and three of them were told that it was wrong: the spelling with a long e is as good.
#[test]
fn a_loan_word_in_o_has_no_right_length() {
    assert!(compare("ಟೊಮೆಟೊ", "ಟೊಮೇಟೊ", Lang::Kn).same());
    assert!(compare("ఆటో", "ఆటొ", Lang::Te).same());
    // Its other sounds still count, and so does the length in a word of the language.
    assert!(!compare("ಟೊಮೆಟೊ", "ತೊಮೆಟೊ", Lang::Kn).same());
    assert!(!compare("ಬೇಕು", "ಬೆಕು", Lang::Kn).same());
}

/// ಟೊಮ್ಯಾಟೊ writes the English "a" of tomato as "yaa", ಟೊಮೇಟೊ writes it as "ee". Two of three voices were told "not heard well".
#[test]
fn the_english_a_of_a_loan_word_has_two_spellings() {
    assert!(compare("ಟೊಮ್ಯಾಟೊ", "ಟೊಮೇಟೊ", Lang::Kn).same());
    assert!(compare("ಟೊಮೆಟೊ", "ಟೊಮ್ಯಾಟೊ", Lang::Kn).same());
    assert!(!compare("ಟೊಮ್ಯಾಟೊ", "ಟೊಮುಟೊ", Lang::Kn).same());
    // In a word of the language the y is a sound of its own: "vyaapaara", trade.
    assert!(!compare("ವ್ಯಾಪಾರ", "ವೇಪಾರ", Lang::Kn).same());
}
