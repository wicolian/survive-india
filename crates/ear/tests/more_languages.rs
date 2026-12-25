//! Eight languages whose sound rules come from reference pages. The first table
//! is the one that protects a speaker: two spellings of one sound are no slip.

use strict_ear::*;

/// The word as it is written, the word as speech-to-text may write it, and why the
/// two sound the same.
const ONE_SOUND: &[(Lang, &str, &str, &str)] = &[
    (Lang::As, "টকা", "তকা", "one row for the curled and the dental letters"),
    (Lang::As, "চাৰি", "ছাৰি", "both letters are s"),
    (Lang::As, "শাক", "সাক", "three letters, one sound"),
    (Lang::As, "জোন", "যোন", "both letters are z"),
    (Lang::As, "বাণী", "বানি", "one n, and no long i"),
    (Lang::As, "আখৰ", "আসৰ", "kh said as the sound of s"),
    (Lang::As, "সময়", "সম\u{09DF}", "one letter with two codes"),
    (Lang::As, "ভাত", "ভাত\u{09CD}", "the last vowel is silent"),
    (Lang::Ne, "भाषा", "भासा", "one s"),
    (Lang::Ne, "बाण", "बान", "one n"),
    (Lang::Ne, "वन", "बन", "v said as b"),
    (Lang::Ne, "मीठो", "मिठो", "no long i in speech"),
    (Lang::Mai, "घोड़ा", "घोरा", "the flapped D is r"),
    (Lang::Mai, "शहर", "सहर", "one s"),
    (Lang::Kok, "भाजी", "बाजी", "the puff is often left out"),
    (Lang::Kok, "दीस", "दिस", "no long i in speech"),
    (Lang::Doi, "घर", "कर", "a tone, not a sound"),
    (Lang::Doi, "भाई", "बाई", "a tone, not a sound"),
    (Lang::Doi, "हत्थ", "अत्थ", "no h sound"),
    (Lang::Brx, "थांखि", "तांकि", "no pair of words by the puff alone"),
    (Lang::Brx, "फंबाय", "फङबाय", "the dot is ng before b too"),
    (Lang::Sa, "वनं", "वनम्", "the dot at the end is m"),
    (Lang::Sd, "ॿार", "बार", "a letter that only Sindhi has, not judged yet"),
    (Lang::Sd, "पट", "पट्ट", "no double sounds"),
    (Lang::Sd, "घरु", "घर", "the last short vowel is weak"),
    (Lang::Sd, "शहर", "षहर", "one sh"),
];

/// A slip that the ear must name, so that the rules above did not make it deaf.
const TWO_SOUNDS: &[(Lang, &str, &str, SlipKind)] = &[
    (Lang::As, "ভাত", "বাত", SlipKind::Aspiration),
    (Lang::As, "গছ", "কছ", SlipKind::Voicing),
    (Lang::Ne, "ठूलो", "थूलो", SlipKind::Retroflex),
    (Lang::Ne, "चपल", "चप्पल", SlipKind::Double),
    (Lang::Mai, "भात", "बात", SlipKind::Aspiration),
    (Lang::Kok, "फळ", "फल", SlipKind::Retroflex),
    (Lang::Doi, "खट्ट", "कट्ट", SlipKind::Aspiration),
    (Lang::Doi, "दिन", "दीन", SlipKind::Length),
    (Lang::Brx, "दै", "थै", SlipKind::Voicing),
    (Lang::Sa, "दिनम्", "दीनम्", SlipKind::Length),
    (Lang::Sa, "धनम्", "दनम्", SlipKind::Aspiration),
    (Lang::Sd, "ॾाढो", "दाढो", SlipKind::Retroflex),
    (Lang::Sd, "खाइ", "काइ", SlipKind::Aspiration),
];

#[test]
fn two_spellings_of_one_sound_are_no_slip() {
    for (lang, a, b, why) in ONE_SOUND {
        assert!(compare(a, b, *lang).same(), "{lang:?} {a} and {b}: {why}: {:?}", compare(a, b, *lang));
        assert!(compare(b, a, *lang).same(), "{lang:?} {b} and {a}: {why}");
    }
}

#[test]
fn a_real_slip_still_has_its_name() {
    for (lang, meant, heard, kind) in TWO_SOUNDS {
        let c = compare(meant, heard, *lang);
        assert!(c.near(), "{lang:?} {meant} said as {heard}: {c:?}");
        assert_eq!(c.slip().map(|s| s.0), Some(*kind), "{lang:?} {meant} said as {heard}");
    }
}

/// Sanskrit says the h that the two dots stand for, and the vowel at the end.
#[test]
fn sanskrit_says_the_end_of_a_word() {
    assert!(!compare("रामः", "राम", Lang::Sa).same());
    assert!(!compare("वन", "वन्", Lang::Sa).same());
    assert!(compare("राम", "राम्", Lang::Hi).same(), "Hindi does not");
}

/// Roman text is what a visitor reads who does not know the letters.
#[test]
fn roman_text_follows_the_speech() {
    for (lang, word, latin) in [
        (Lang::As, "অসম", "oxom"),
        (Lang::As, "চাৰি", "sari"),
        (Lang::Brx, "गासै", "gasai"),
        (Lang::Brx, "फंबाय", "phongbay"),
        (Lang::Ne, "हुन्छ", "hunchha"),
        (Lang::Sa, "वनम्", "vanam"),
        (Lang::Sa, "वन", "vana"),
    ] {
        assert_eq!(strict_ear::roman(word, lang), latin, "{lang:?} {word}");
    }
}

/// A price said in digits is read in every language, also without number words.
#[test]
fn digits_are_a_price() {
    for lang in [Lang::Ne, Lang::Kok, Lang::Mai, Lang::Doi, Lang::Brx, Lang::Sa, Lang::As, Lang::Sd] {
        assert_eq!(rupees("150", lang), Some(150), "{lang:?}");
    }
}
