//! Prices a passenger or a driver says. A wrong number here is wrong money.

use strict_ear::{rupees, Lang};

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
