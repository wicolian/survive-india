//! Prices a passenger or a driver says. A wrong number here is wrong money.

use strict_ear::{english_numbers, roman_as_people_write, rupees, Lang};

fn check(lang: Lang, cases: &[(&str, Option<u32>)]) {
    for (said, want) in cases {
        assert_eq!(rupees(said, lang), *want, "{said}");
    }
}

#[test]
fn one_hundred_and_fifty_in_every_language() {
    let said = [
        (Lang::Kn, "ನೂರ ಐವತ್ತು ರೂಪಾಯಿ"),
        (Lang::Kn, "ನೂರೈವತ್ತು ಕೊಡ್ತೀನಿ"),
        (Lang::Hi, "डेढ़ सौ रुपये"),
        (Lang::Hi, "एक सौ पचास"),
        (Lang::Ta, "நூற்றி ஐம்பது ரூபாய்"),
        (Lang::Ta, "நூத்தி அம்பது"),
        (Lang::Te, "నూట యాభై రూపాయలు"),
        (Lang::Ml, "നൂറ്റമ്പത് രൂപ"),
        (Lang::Mr, "दीडशे रुपये"),
        (Lang::Bn, "দেড়শো টাকা"),
        (Lang::Bn, "একশো পঞ্চাশ টাকা"),
        (Lang::Gu, "દોઢસો રૂપિયા"),
        (Lang::Pa, "ਡੇਢ ਸੌ ਰੁਪਏ"),
        (Lang::Od, "ଦେଢ଼ଶହ ଟଙ୍କା"),
    ];
    for (lang, text) in said {
        assert_eq!(rupees(text, lang), Some(150), "{text}");
    }
}

#[test]
fn bargaining_in_kannada() {
    check(Lang::Kn, &[
        ("ನೂರಕ್ಕೆ ಬರ್ತೀರಾ", Some(100)),
        ("ಇನ್ನೂರ ಐವತ್ತಕ್ಕೆ ಬನ್ನಿ", Some(250)),
        ("ಎಂಬತ್ತು ರೂಪಾಯಿ ಸಾಕು", Some(80)),
        ("ಸಾವಿರದ ಇನ್ನೂರು", Some(1200)),
        ("ನಾವು ಎರಡು ಜನ, 150 ಕೊಡ್ತೀವಿ", Some(150)),
        ("₹220 ಜಾಸ್ತಿ ಆಯ್ತು", Some(220)),
        ("೧೫೦ ರೂಪಾಯಿ", Some(150)),
        ("ಇನ್ನೂರು ಬೇಡ, ನೂರ ಇಪ್ಪತ್ತು ರೂಪಾಯಿ", Some(120)),
        ("ಐದು", Some(5)),
        ("ಮೀಟರ್ ಹಾಕಿ", None),
        ("ಮೆಜೆಸ್ಟಿಕ್ ಗೆ ಹತ್ತಿರ ಇದೆ", None),
        ("", None),
    ]);
}

#[test]
fn english_numbers_inside_the_line() {
    check(Lang::Kn, &[
        ("one fifty ಕೊಡ್ತೀನಿ ಅಣ್ಣ", Some(150)),
        ("ಒನ್ ಫಿಫ್ಟಿ ಕೊಡ್ತೀನಿ", Some(150)),
        ("two twenty five rupees", Some(225)),
        ("one hundred and eighty ಸಾಕು", Some(180)),
        ("Rs 1,500", Some(1500)),
        ("ಟೂ ಹಂಡ್ರೆಡ್", Some(200)),
    ]);
    check(Lang::En, &[("one fifty is enough", Some(150)), ("two people", None)]);
}

#[test]
fn halves_and_quarters_of_a_hundred() {
    check(Lang::Hi, &[
        ("ढाई सौ", Some(250)),
        ("साढ़े तीन सौ", Some(350)),
        ("सवा सौ", Some(125)),
        ("पौने दो सौ", Some(175)),
        ("2 सौ", Some(200)),
        ("एक हज़ार दो सौ पचास", Some(1250)),
        ("दो तीन लोग हैं", None),
        ("आधा", None),
    ]);
    check(Lang::Mr, &[("अडीचशे", Some(250)), ("साडेतीनशे रुपये", Some(350)), ("एकशे वीस", Some(120))]);
}

/// Speech-to-text stores the last letter of "nine" whole (U+09DF) or in parts. 950 was read as 50 when it came whole.
#[test]
fn a_bengali_price_reads_the_same_whole_or_in_parts() {
    for (say, rupees_said) in [("নয় টাকা", 9), ("পঁয়তাল্লিশ টাকা", 45), ("ছয়শ টাকা", 600), ("নয়শ পঞ্চাশ", 950), ("সোয়া একশ", 125)] {
        let parts = say.replace('\u{9DF}', "\u{9AF}\u{9BC}");
        let whole = parts.replace("\u{9AF}\u{9BC}", "\u{9DF}");
        assert_ne!(parts, whole);
        assert_eq!((rupees(&parts, Lang::Bn), rupees(&whole, Lang::Bn)), (Some(rupees_said), Some(rupees_said)), "{say}");
    }
}

/// Every price that the game says, as the content file writes it, reads back as that price.
#[test]
fn every_price_in_the_content_reads_back() {
    #[derive(serde::Deserialize)]
    struct Numbers {
        lang: Lang,
        say: std::collections::BTreeMap<String, String>,
        #[serde(default)]
        english: std::collections::BTreeMap<String, String>,
    }
    let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../../content/numbers");
    let (mut read, mut english) = (0, 0);
    for file in std::fs::read_dir(dir).expect("content/numbers") {
        let text = std::fs::read_to_string(file.unwrap().path()).unwrap();
        let n: Numbers = serde_json::from_str(&text).unwrap();
        for (value, say) in &n.say {
            assert_eq!(rupees(say, n.lang), value.parse().ok(), "{:?} {say}", n.lang);
            read += 1;
        }
        // The price in English too, and on the screen it is written as a person writes it.
        for (value, say) in &n.english {
            assert_eq!(rupees(say, n.lang), value.parse().ok(), "{:?} {say}", n.lang);
            let shown = roman_as_people_write(say, n.lang);
            assert_eq!(rupees(&shown, Lang::En), value.parse().ok(), "{:?} {say}: {shown}", n.lang);
            english += 1;
        }
    }
    assert!(read >= 500, "{read}");
    assert!(english >= 200, "{english}");
}

/// 150 and 180 in English, in the letters of each language of the street. People say a price like this inside their own sentence.
const IN_ENGLISH: [(Lang, &str, &str); 10] = [
    (Lang::Kn, "ಒನ್ ಫಿಫ್ಟಿ/ವನ್ ಫಿಫ್ಟಿ/ಒನ್‌ಫಿಫ್ಟಿ/ಒನ್ ಫಿಫ್ಟಿಗೆ/ಒನ್ ಫಿಫ್ಟಿಕೊಡ್ತೀನಿ", "ಒನ್ ಎಯ್ಟಿ/ಒನ್ ಏಟಿ"),
    (Lang::Hi, "वन फिफ्टी/वन फ़िफ़्टी/वनफिफ्टी", "वन एटी/वन एट्टी/वनएटी"),
    (Lang::Ta, "ஒன் ஃபிஃப்டி/ஒன் பிஃப்டி/ஒன்ஃபிஃப்டி/ஒன் ஃபிஃப்டிக்கு", "ஒன் எயிட்டி/ஒன் எய்ட்டி"),
    (Lang::Te, "వన్ ఫిఫ్టీ/వన్ ఫిఫ్టి/వన్‌ఫిఫ్టీ/వన్ ఫిఫ్టీకి", "వన్ ఎయిటీ/వన్ ఎయ్టీ"),
    (Lang::Ml, "വൺ ഫിഫ്റ്റി/വൺ ഫിഫ്ടി/വൺഫിഫ്റ്റി/വൺ ഫിഫ്റ്റിക്ക്", "വൺ എയ്റ്റി/വൺ എയിറ്റി"),
    (Lang::Mr, "वन फिफ्टी/वनफिफ्टी/वन फिफ्टीला", "वन एटी/वन एइटी"),
    (Lang::Bn, "ওয়ান ফিফটি/ওয়ান ফিফ্টি/ওয়ানফিফটি", "ওয়ান এইটি/ওয়ান এইটটি"),
    (Lang::Gu, "વન ફિફ્ટી/વનફિફ્ટી/વન ફિફ્ટીમાં", "વન એઇટી/વન એટી"),
    (Lang::Pa, "ਵਨ ਫਿਫਟੀ/ਵਨਫਿਫਟੀ", "ਵਨ ਏਟੀ/ਵਨ ਐਟੀ"),
    (Lang::Od, "ୱାନ ଫିଫ୍ଟି/ୱାନ ଫିଫଟି/ୱାନଫିଫ୍ଟି", "ୱାନ ଏଇଟି"),
];

/// A price in English is money too. When it is read as nothing, or as 50, the driver answers a bid that nobody made.
#[test]
fn a_price_said_in_english_is_read_in_every_language_of_the_street() {
    for (lang, fifty, eighty) in IN_ENGLISH {
        for (value, spellings) in [(150, fifty), (180, eighty)] {
            for said in spellings.split('/') {
                assert_eq!(rupees(said, lang), Some(value), "{lang:?} {said}");
            }
        }
        for said in ["one fifty", "onefifty", "One-fifty", "one 50", "150", "₹150", "one hundred and fifty"] {
            assert_eq!(rupees(said, lang), Some(150), "{lang:?} {said}");
        }
    }
}

/// Bengali and Odia "eiTi" is "this one", Tamil "ten" is south, Malayalam "teen" is honey, Hindi "van" is a forest.
#[test]
fn a_word_that_only_sounds_like_an_english_number_is_no_price() {
    for (lang, said) in [(Lang::Bn, "এটি কত"), (Lang::Bn, "এইটি ভালো"), (Lang::Od, "ଏଇଟି କେତେ"), (Lang::Ta, "தென் பக்கம்"), (Lang::Ml, "തേൻ വേണം"), (Lang::Hi, "वन में")] {
        assert_eq!((rupees(said, lang), english_numbers(said, lang)), (None, vec![]), "{said}");
    }
    assert_eq!(rupees("এইটি টাকা", Lang::Bn), Some(80));
}
