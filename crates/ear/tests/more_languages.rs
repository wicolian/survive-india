//! Twelve languages whose sound rules come from reference pages. The first table
//! is the one that protects a speaker: two spellings of one sound are no slip.

use strict_ear::*;

/// The word as it is written, the word as speech-to-text may write it, and why the
/// two sound the same.
const ONE_SOUND: &[(Lang, &str, &str, &str)] = &[
    (Lang::As, "টকা", "তকা", "one row for the curled and the dental letters"),
    (Lang::As, "চাৰি", "ছাৰি", "both letters are s"),
    (Lang::As, "বড়", "বৰ", "the flapped D is r"),
    (Lang::As, "ঝৰ", "জৰ", "both letters are z, with no puff"),
    (Lang::As, "বাণী", "বানি", "one n, and no long i"),
    (Lang::As, "আখৰ", "আসৰ", "kh said as the sound of s"),
    (Lang::As, "সময়", "সম\u{09DF}", "one letter with two codes"),
    (Lang::As, "হঠাৎ", "হঠাত", "a t with a letter of its own"),
    (Lang::Ne, "भाषा", "भासा", "one s"),
    (Lang::Ne, "बाण", "बान", "one n"),
    (Lang::Ne, "वन", "बन", "v said as b"),
    (Lang::Ne, "मीठो", "मिठो", "no long i in speech"),
    (Lang::Mai, "घोड़ा", "घोरा", "the flapped D is r"),
    (Lang::Mai, "शहर", "सहर", "one s"),
    (Lang::Mai, "कोण", "कोन", "one n"),
    (Lang::Kok, "भाजी", "बाजी", "the puff is often left out"),
    (Lang::Kok, "दीस", "दिस", "no long i in speech"),
    (Lang::Kok, "प्रकारचें", "प्रकारचे", "speech-to-text drops the nasal sign at the end"),
    (Lang::As, "কৰোঁ", "কৰো", "speech-to-text drops the nasal sign at the end"),
    (Lang::Doi, "कदें", "कदे", "speech-to-text drops the nasal sign at the end"),
    (Lang::Doi, "घर", "कर", "a tone, not a sound"),
    (Lang::Doi, "भाई", "बाई", "a tone, not a sound"),
    (Lang::Doi, "हत्थ", "अत्थ", "no h sound"),
    (Lang::Doi, "पढ़ना", "पड़ना", "a tone on the flapped D"),
    (Lang::Brx, "थांखि", "तांकि", "no pair of words by the puff alone"),
    (Lang::Brx, "फंबाय", "फङबाय", "the dot is ng before b too"),
    (Lang::Sa, "वनं", "वनम्", "the dot at the end is m"),
    (Lang::Sd, "ॿार", "बार", "a letter that only Sindhi has, not judged yet"),
    (Lang::Sd, "पट", "पट्ट", "no double sounds"),
    (Lang::Sd, "घरु", "घर", "the last short vowel is weak"),
    (Lang::Sd, "ॻोठु", "गोठु", "a letter that only Sindhi has, not judged yet"),
    (Lang::Ne, "घण्टा", "घंटा", "two ways to write one n"),
    (Lang::Ne, "काठमाण्डौ", "काठमांडौ", "two ways to write one n"),
    (Lang::Mai, "इंटरनेशनल", "इण्टरनेशनल", "two ways to write one n, from a real answer"),
    (Lang::Mai, "पण्डित", "पंडित", "two ways to write one n"),
    (Lang::Ne, "संसार", "सन्सार", "two ways to write a nasal before s"),
    (Lang::Ne, "संस्था", "सन्स्था", "two ways to write a nasal before s"),
    (Lang::Ne, "संविधान", "सम्विधान", "two ways to write a nasal before v"),
    (Lang::Ne, "संयोग", "सन्योग", "two ways to write a nasal before y"),
    (Lang::Ne, "सिंह", "सिन्ह", "two ways to write a nasal before h"),
    (Lang::Ne, "हँसिलो", "हन्सिलो", "two ways to write a nasal before s"),
    (Lang::Mai, "इंसान", "इन्सान", "two ways to write a nasal before s"),
    (Lang::Mai, "संरक्षण", "सम्रक्षण", "two ways to write a nasal before r"),
    (Lang::Mai, "संलग्न", "सम्लग्न", "two ways to write a nasal before l"),
    (Lang::Mai, "वंश", "वन्श", "two ways to write a nasal before sh"),
    (Lang::As, "সঞ্চয়", "সংচয়", "two ways to write one n"),
    (Lang::Brx, "गन्ज", "गंज", "two ways to write one n"),
    (Lang::Mai, "घोड़ा", "घोडा", "a lost dot"),
    (Lang::Mai, "पढ़ब", "पढब", "a lost dot"),
    (Lang::As, "বড়", "বড", "a lost dot"),
    (Lang::Brx, "गोड़ा", "गोडा", "a lost dot"),
    (Lang::As, "কাৰ্য্য", "কাৰ্য", "the old and the new spelling"),
    (Lang::As, "পৰ্য্যটনৰ", "পৰ্যটনৰ", "the old and the new spelling, from a real answer"),
    (Lang::Brx, "बर\u{2BC}", "बर'", "one apostrophe in two codes"),
    (Lang::Doi, "ग\u{2BC}ल", "ग\u{2019}ल", "one apostrophe in two codes"),
    (Lang::Sat, "ᱱᱤᱛᱳᱜ", "ᱱᱤᱛᱚᱜ", "two letters for o, from a real answer"),
    (Lang::Sat, "ᱤᱧᱟᱹᱜ", "ᱤᱧᱟᱜ", "the dot is left out, from a real answer"),
    (Lang::Sat, "ᱠᱞᱟᱩᱰᱤᱭᱚ", "ᱠᱞᱟᱣᱰᱤᱭᱳ", "au with u or with w, from a real answer"),
    (Lang::Sat, "ᱦᱩᱭᱩᱜᱼᱟ", "ᱦᱩᱭᱩᱜᱟ", "a sign that carries no sound here"),
    (Lang::Sat, "ᱫᱟᱜ", "ᱫᱟᱠ", "the last stop is shut off, so k and g are one"),
    (Lang::Sat, "ᱟᱲᱟᱜ", "ᱟᱨᱟᱜ", "two letters for r, from a real answer: nobody has told us yet if they are two sounds"),
    (Lang::Sat, "ᱠᱟᱬᱰᱟ", "ᱠᱟᱱᱰᱟ", "one n"),
    (Lang::Mni, "ꯑꯩ", "ꯑꯏ", "ei with its sign or with two letters"),
    (Lang::Mni, "ꯂꯥꯢ", "ꯂꯥꯏ", "two letters for i"),
    (Lang::Mni, "ꯆꯪ", "ꯆꯡ", "two letters for ng"),
    (Lang::Mni, "ꯑꯣꯛ", "ꯑꯣꯀ꯭", "a closed letter, or an open one with the sign that closes it"),
    (Lang::Mni, "ꯑꯣꯐꯤꯁ", "ꯑꯣꯐꯤꯁ꯭", "s has no closed form"),
    (Lang::Mni, "ꯑꯦ", "ꯑꯦ꯬", "the sign for a tone"),
    (Lang::Ur, "کیئے", "کیے", "with and without the step, from a real answer"),
    (Lang::Ur, "لئے", "لیے", "two spellings of one word"),
    (Lang::Ur, "طوطا", "توتا", "two letters for t"),
    (Lang::Ur, "ضمیر", "زمیر", "two letters for z"),
    (Lang::Ur, "عام", "آم", "nobody says the first letter"),
    (Lang::Ur, "بعد", "باد", "nobody says the letter in the middle, it makes the vowel long"),
    (Lang::Ur, "راستہ", "راستا", "an h that is a vowel at the end"),
    (Lang::Ur, "کہ", "کے", "both are said ke"),
    (Lang::Ur, "اُردُو", "اردو", "the marks for short vowels"),
    (Lang::Ur, "آ\u{654}ئی", "آئی", "a mark that carries no sound"),
    (Lang::Ur, "ا\u{653}ج", "آج", "one letter in two codes"),
    (Lang::Ur, "كيا", "کیا", "Arabic codes for the same letters"),
    (Lang::Ur, "کیونکہ", "کیوںکہ", "a nasal before a stop, in one word or two"),
    (Lang::Ur, "چونکہ", "چوںکہ", "a nasal before a stop, in one word or two"),
    (Lang::Ur, "حالانکہ", "حالاںکہ", "a nasal before a stop, in one word or two"),
    (Lang::Ur, "چنانچہ", "چناںچہ", "a nasal before a stop, in one word or two"),
    (Lang::Ur, "کیلئے", "کےلیے", "e inside a word is written with the letter for i"),
    (Lang::Ur, "بیشک", "بےشک", "e inside a word is written with the letter for i"),
    (Lang::Ur, "بیکار", "بےکار", "e inside a word is written with the letter for i"),
    (Lang::Ur, "بیچین", "بےچین", "e inside a word is written with the letter for i"),
    (Lang::Ur, "منہ", "منھ", "two letters for h after n"),
    (Lang::Ur, "تمہارا", "تمھارا", "two letters for h after m"),
    (Lang::Ur, "اسح\u{670}ق", "اسحاق", "a small alef is a long a"),
    (Lang::Ur, "رحم\u{670}ن", "رحمان", "a small alef is a long a"),
    (Lang::Ur, "رحم\u{670}ن", "رحمن", "most text leaves the small alef out"),
    (Lang::Ur, "الل\u{651}\u{670}ہ", "اللہ", "most text leaves the small alef out"),
    (Lang::Ur, "شکریہ", "شکریا", "two spellings of one word"),
    (Lang::Ks, "خۅدیٚو", "خۅدیو", "a vowel letter of its own"),
    (Lang::Ks, "قۅدُر", "قۅدر", "a vowel letter of its own"),
    (Lang::Ks, "ہیٚکو", "ہٮ۪کو", "two ways to write a vowel, from a real answer"),
    (Lang::Ks, "گَرِکؠن", "گرِکٮ۪ن", "two ways to write a soft consonant, from a real answer"),
    (Lang::Ks, "مُتلِق", "مُتعلِق", "a letter that nobody says, from a real answer"),
    (Lang::Ks, "میں", "مین٘", "two ways to write the nasal sign"),
    (Lang::As, "ল\u{2BC}ৰা", "ল\u{2BC}ৰা", "a word is the same as itself"),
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
    (Lang::Sat, "ᱫᱟᱜ", "ᱰᱟᱜ", SlipKind::Retroflex),
    (Lang::Sat, "ᱠᱷᱚᱱ", "ᱠᱚᱱ", SlipKind::Aspiration),
    (Lang::Sat, "ᱜᱟᱛᱮ", "ᱠᱟᱛᱮ", SlipKind::Voicing),
    (Lang::Mni, "ꯈꯥ", "ꯀꯥ", SlipKind::Aspiration),
    (Lang::Ur, "ڈال", "دال", SlipKind::Retroflex),
    (Lang::Ur, "پڑھ", "پڑ", SlipKind::Aspiration),
    (Lang::Ur, "گھر", "گر", SlipKind::Aspiration),
    (Lang::Ur, "پانی", "بانی", SlipKind::Voicing),
    (Lang::Ur, "شام", "سام", SlipKind::Sibilant),
    (Lang::Ur, "زمین", "جمین", SlipKind::Sibilant),
    (Lang::Ur, "ہوں", "ہو", SlipKind::Nasal),
    (Lang::Ur, "نہ", "نا", SlipKind::Length),
    (Lang::Ks, "ٹوٗپۍ", "توٗپۍ", SlipKind::Retroflex),
    (Lang::Ks, "کھَسُن", "کَسُن", SlipKind::Aspiration),
    (Lang::Mni, "ꯕꯥ", "ꯄꯥ", SlipKind::Voicing),
    (Lang::Mni, "ꯃꯤ", "ꯃꯦ", SlipKind::Vowel),
    (Lang::Mni, "ꯂꯝ", "ꯂꯥꯝ", SlipKind::Vowel),
    (Lang::Mni, "ꯆꯥꯡ", "ꯆꯥꯟ", SlipKind::Nasal),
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

/// The rules above forgive one sound for another. These are close to such a rule, and outside it.
#[test]
fn a_rule_for_one_sound_does_not_reach_the_next_one() {
    for (lang, meant, heard, why) in [
        (Lang::As, "ঘৰ", "সৰ", "kh is mixed with s, gh is not"),
        (Lang::As, "হঠাৎ", "হঠাৰ", "the last letter is t, not r"),
        (Lang::Ne, "भन", "वन", "v is said b, not bh"),
        (Lang::Mai, "भन", "वन", "v is said b, not bh"),
        (Lang::Sd, "जो", "जे", "an o or e at the end is grammar"),
        (Lang::Sd, "छोकरो", "छोकरे", "an o or e at the end is grammar"),
        (Lang::Sd, "घर", "घरे", "an o or e at the end is grammar"),
        (Lang::Ne, "बाण", "बाट", "an n is no stop"),
        (Lang::Ne, "संसार", "ससार", "the nasal before s is a sound"),
        (Lang::Mai, "तुम्हार", "तुन्हार", "two letters for two nasals, and no sign that stands for both"),
        (Lang::As, "কাক্কা", "কাকা", "a double letter counts when no r stands before it"),
        (Lang::Mai, "घोरा", "घोडा", "r is not D: only the flapped D is both"),
        (Lang::Sat, "ᱠᱟᱛᱮ", "ᱜᱟᱛᱮ", "k and g are one at the end of a word only"),
        (Lang::Sat, "ᱠᱚᱭ", "ᱠᱤ", "an o before an i is a sound"),
        (Lang::Mni, "ꯀꯩ", "ꯀꯤ", "ei is not i"),
        (Lang::Ur, "سوال", "سول", "a w before a vowel, and a long a after it"),
        (Lang::Ur, "بیٹا", "بیٹی", "the last vowel is written"),
        (Lang::Ur, "رات", "بات", "another word"),
        (Lang::Ur, "کی", "کے", "at the end of a word i and e are two words"),
        (Lang::Ur, "رویہ", "رویا", "an attitude, and he wept"),
        (Lang::Ur, "چمن", "چنن", "m and n are two sounds when no stop follows"),
        (Lang::Ur, "جاں", "جان", "an n at the end of a word is a sound"),
        (Lang::Ur, "کم", "کام", "only the small alef is free, not a full one"),
        (Lang::Ks, "بَتہٕ", "کَتہٕ", "vowels are free, consonants are not"),
        (Lang::Mni, "ꯀꯛ", "ꯀꯀ", "k has a closed form, so an open one holds a vowel"),
        (Lang::Kok, "आंत", "आत", "the nasal inside a word counts, only the one at the end does not"),
        (Lang::Ne, "हुँ", "हु", "the nasal sign at the end counts outside Konkani, Assamese and Dogri"),
    ] {
        assert!(!compare(meant, heard, lang).same(), "{lang:?} {meant} and {heard}: {why}");
    }
}

/// Four letters belong to Sindhi alone. Every other language skips them, as it did before Sindhi came.
#[test]
fn the_letters_of_sindhi_are_read_in_sindhi_only() {
    for letter in ["ॻ", "ॼ", "ॾ", "ॿ"] {
        for lang in [Lang::Hi, Lang::Mr, Lang::Ne, Lang::En] {
            assert_eq!(aksharas(&format!("था{letter}"), lang), [format!("था{letter}")], "{lang:?} {letter}");
            assert!(aksharas(letter, lang).is_empty(), "{lang:?} {letter}");
        }
        assert!(compare("था", &format!("था{letter}"), Lang::Hi).same(), "{letter}");
        assert_eq!(strict_ear::roman(&format!("{letter}ाल"), Lang::Hi), "aal", "{letter}");
        assert_eq!(aksharas(&format!("था{letter}"), Lang::Sd).len(), 2, "{letter}");
    }
}

/// A screen marks one written syllable at a time, also where the script writes one letter after the other.
#[test]
fn the_scripts_with_their_own_layout_split_into_syllables() {
    assert_eq!(aksharas("ᱥᱟᱱᱛᱟᱲᱤ ᱠᱷᱚᱱ᱾", Lang::Sat), ["ᱥᱟ", "ᱱᱛᱟ", "ᱲᱤ", "ᱠᱷᱚ", "ᱱ"]);
    assert_eq!(aksharas("ꯄ꯭ꯔꯣꯕ꯭ꯂꯦꯝ꯫", Lang::Mni), ["ꯄ꯭ꯔꯣ", "ꯕ꯭ꯂꯦ", "ꯝ"]);
    assert_eq!(aksharas("ایک گھر، بھائی۔", Lang::Ur), ["ای", "ک", "گھ", "ر", "بھا", "ئی"]);
}

/// A clean line in these scripts is heard as said, and a near word is named in the right place.
#[test]
fn a_line_in_the_other_scripts_gets_verdicts() {
    for (lang, line, near, at) in [(Lang::Sat, "ᱱᱚᱸᱰᱮ ᱠᱷᱚᱱ ᱫᱟᱜ", "ᱠᱚᱱ", 0), (Lang::Mni, "ꯑꯩ ꯈꯥ ꯆꯠꯂꯤ", "ꯀꯥ", 0), (Lang::Ur, "یہ گھر بڑا ہے۔", "گر", 0), (Lang::Ks, "یِہ کھَسُن چھُ", "کَسُن", 0)] {
        let plan = plan(line, lang);
        let whole = |text: &str| ProbeResult { id: 0, text: text.into(), words: vec![] };
        let clean = report(&plan, &[whole(line)]);
        assert!(clean.words.iter().all(|w| w.verdict == Verdict::Ok), "{lang:?} {clean:?}");
        let said = line.split(' ').enumerate().map(|(i, w)| if i == 1 { near } else { w }).collect::<Vec<_>>().join(" ");
        let slip = report(&plan, &[whole(&said)]);
        assert_eq!(slip.words[1].verdict, Verdict::Slip, "{lang:?} {slip:?}");
        assert_eq!(slip.words[1].slip.as_ref().unwrap().at, [at], "{lang:?}");
    }
}

/// The verdicts of a word or two of Urdu, between آج and تک, when every listen writes `heard` for it.
fn urdu(meant: &str, heard: &str) -> Vec<Verdict> {
    let (plan, words) = (plan(&format!("آج {meant} تک"), Lang::Ur), meant.split(' ').count());
    let n = heard.split(' ').count();
    let time = |i: usize| 0.5 + 0.8 * i as f32 / n as f32;
    let mut said = vec![HeardWord { text: "آج".into(), start: 0.0, end: 0.5 }];
    said.extend(heard.split(' ').enumerate().map(|(i, w)| HeardWord { text: w.into(), start: time(i), end: time(i + 1) }));
    said.push(HeardWord { text: "تک".into(), start: 1.3, end: 1.8 });
    let mut answers = vec![ProbeResult { id: 0, text: format!("آج {heard} تک"), words: said }];
    for _round in 0..2 {
        let more = next_careful(&plan, &answers).into_iter().map(|p| {
            let (a, b) = p.span.unwrap();
            let text = format!("{}{heard}{}", if a < 0.3 { "آج " } else { "" }, if b > 1.6 { " تک" } else { "" });
            ProbeResult { id: p.id, text, words: vec![] }
        });
        answers.extend(more.collect::<Vec<_>>());
    }
    report(&plan, &answers).words[1..=words].iter().map(|w| w.verdict).collect()
}

/// Urdu writes many words in one piece or in two: "kyunke" and "kyun ke", "beshak" and "be shak". Every listen writes the other
/// way. Nobody made a slip. A mark that has no sound can stand on the n.
#[test]
fn an_urdu_word_in_one_piece_or_in_two_is_no_slip() {
    for (one, two) in [("کیونکہ", "کیوں کہ"), ("چونکہ", "چوں کہ"), ("حالانکہ", "حالاں کہ"), ("چنانچہ", "چناں چہ"), ("کیلئے", "کے لیے"), ("بیشک", "بے شک"), ("بیکار", "بے کار"), ("بیچین", "بے چین"),
        ("کیون\u{652}کہ", "کیوں کہ"), ("کیون\u{640}کہ", "کیوں کہ"), ("چنان\u{652}چہ", "چناں چہ")] {
        for (meant, heard) in [(one, two), (two, one)] {
            let verdicts = urdu(meant, heard);
            assert!(verdicts.iter().all(|v| *v == Verdict::Ok), "{meant} heard as {heard}: {verdicts:?}");
        }
    }
}

/// Before b and p an n is said m, but Urdu does not write if a vowel stands between: "gumbad", or two words. So that is a doubt.
/// Before any other letter, and at the start of a word, n for m is another word.
#[test]
fn n_and_m_in_urdu_are_a_doubt_before_b_and_a_slip_elsewhere() {
    for (a, b, verdict) in [("گنبد", "گمبد", Verdict::Unsure), ("تنباکو", "تمباکو", Verdict::Unsure), ("مگر", "نگر", Verdict::Slip), ("امامت", "امانت", Verdict::Slip),
        ("سمجھ", "سنجھ", Verdict::Slip), ("نبی", "مبی", Verdict::Slip), ("کیوںکہ", "کیومکہ", Verdict::Slip)] {
        for (meant, heard) in [(a, b), (b, a)] {
            assert_eq!(urdu(meant, heard), [verdict], "{meant} heard as {heard}");
        }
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
        (Lang::As, "হঠাৎ", "hothat"),
        (Lang::Brx, "गासै", "gasai"),
        (Lang::Brx, "बेयाव", "beyao"),
        (Lang::Brx, "बुजियाखै", "bujiyakhai"),
        (Lang::Brx, "फंबाय", "phongbay"),
        (Lang::Ne, "हुन्छ", "hunchha"),
        (Lang::Ne, "संसार", "sansaar"),
        (Lang::Sa, "वनम्", "vanam"),
        (Lang::Sat, "ᱥᱟᱱᱛᱟᱲᱤ", "santaRi"),
        (Lang::Sat, "ᱡᱚᱦᱟᱨ", "johar"),
        (Lang::Sat, "ᱫᱟᱜ", "dak"),
        (Lang::Sat, "ᱤᱧ ᱫᱚ", "iny do"),
        (Lang::Mni, "ꯃꯩꯇꯩꯂꯣꯟ", "meiteilon"),
        (Lang::Mni, "ꯑꯩ ꯄꯥꯝꯗꯦ꯫", "ei paamde."),
        (Lang::Mni, "ꯋꯥꯍꯩ", "waahei"),
        (Lang::Ur, "آپ", "aap"),
        (Lang::Ur, "پانی", "paanii"),
        (Lang::Ur, "سوال", "savaal"),
        (Lang::Ur, "پڑھنا", "paRhnaa"),
        (Lang::Ur, "وہ", "vo"),
        (Lang::Ur, "مدد؟", "madad?"),
        (Lang::Ks, "یہِ کوٗتاہ چھُ؟", "yi kuutaah chhu?"),
        (Lang::Ks, "یَتہِ رُکِو۔", "yati rukiv."),
        (Lang::Ks, "درٛۆگ", "drog"),
        (Lang::Ks, "بہٕ چھُس", "bi chhus"),
        (Lang::Sa, "वन", "vana"),
    ] {
        assert_eq!(strict_ear::roman(word, lang), latin, "{lang:?} {word}");
    }
}

/// A price said in digits is read in every language, also without number words.
#[test]
fn digits_are_a_price() {
    for lang in [Lang::Ne, Lang::Kok, Lang::Mai, Lang::Doi, Lang::Brx, Lang::Sa, Lang::As, Lang::Sd, Lang::Sat, Lang::Mni, Lang::Ur, Lang::Ks] {
        assert_eq!(rupees("150", lang), Some(150), "{lang:?}");
    }
    assert_eq!(rupees("᱑᱕᱐", Lang::Sat), Some(150));
    assert_eq!(rupees("꯱꯵꯰", Lang::Mni), Some(150));
    assert_eq!(rupees("۱۵۰", Lang::Ur), Some(150));
}

/// An app can see that a language has no score, without a list of its own. The ten keep the JSON they had.
#[test]
fn a_report_says_when_the_language_has_no_score() {
    let json = |lang: Lang| {
        let plan = plan("150", lang);
        let heard = ProbeResult { id: 0, text: "150".into(), words: vec![] };
        serde_json::to_value(report(&plan, &[heard])).unwrap()
    };
    use Lang::*;
    for lang in [Kn, Hi, Ta, Te, Ml, Mr, Bn, Gu, Pa, Od] {
        let answer = json(lang);
        assert_eq!(answer.get("measured"), None, "{lang:?}");
        assert!(serde_json::from_value::<Report>(answer).unwrap().measured, "{lang:?}: an answer of an older build reads as measured");
    }
    for lang in [Ne, Kok, Mai, Doi, Brx, Sa, As, Sd, Sat, Mni, Ur, Ks, En] {
        let answer = json(lang);
        assert_eq!(answer["measured"], false, "{lang:?}");
        assert!(!serde_json::from_value::<Report>(answer).unwrap().measured, "{lang:?}");
    }
}
