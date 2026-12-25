//! Written syllables and the Roman spelling: what the learner reads on screen.

use strict_ear::*;

#[test]
fn a_cluster_is_one_akshara_and_a_final_consonant_is_its_own() {
    let cases: &[(Lang, &str, &[&str])] = &[
        (Lang::Kn, "ಹಳ್ಳಿ", &["ಹ", "ಳ್ಳಿ"]),
        (Lang::Kn, "ಮೆಜೆಸ್ಟಿಕ್", &["ಮೆ", "ಜೆ", "ಸ್ಟಿ", "ಕ್"]),
        (Lang::Hi, "क्षमा", &["क्ष", "मा"]),
        (Lang::Hi, "हिंदी", &["हिं", "दी"]),
        (Lang::Ta, "பள்ளி", &["ப", "ள்ளி"]),
        (Lang::Te, "అమ్మ", &["అ", "మ్మ"]),
        (Lang::Ml, "അവൻ", &["അ", "വ", "ൻ"]),
        (Lang::Bn, "উৎসব", &["উ", "ৎ", "স", "ব"]),
        (Lang::Pa, "ਪੱਕਾ", &["ਪੱ", "ਕਾ"]),
        (Lang::Od, "ବଡ଼", &["ବ", "ଡ଼"]),
        (Lang::Kn, "ಬಸ್ stop 150!", &["ಬ", "ಸ್", "stop", "150"]),
    ];
    for (lang, word, want) in cases {
        assert_eq!(aksharas(word, *lang), *want, "{word}");
    }
}

#[test]
fn roman_shows_every_contrast_a_learner_must_hear() {
    let cases = [
        (Lang::Kn, "ಹಳ್ಳಿ", "haLLi"),
        (Lang::Kn, "ಹಲ್ಲಿ", "halli"),
        (Lang::Kn, "ಹಾಲು", "haalu"),
        (Lang::Kn, "ಬೆಂಗಳೂರು", "bengaLuuru"),
        (Lang::Kn, "ಎಷ್ಟು ಆಗುತ್ತೆ?", "eShTu aagutte?"),
        (Lang::Hi, "लड़का", "laRkaa"),
        (Lang::Hi, "कमल", "kamal"),
        (Lang::Hi, "खाना", "khaanaa"),
        (Lang::Hi, "मैं", "main"),
        (Lang::Hi, "हिंदी", "hindii"),
        (Lang::Ta, "தமிழ்", "tamizh"),
        (Lang::Ta, "பள்ளி", "paLLi"),
        (Lang::Ta, "எங்கே", "engee"),
        (Lang::Ta, "படம்", "paDam"),
        (Lang::Te, "ఎంత", "enta"),
        (Lang::Ml, "മരം", "maram"),
        (Lang::Ml, "മറം", "marram"),
        (Lang::Ml, "എനിക്ക്", "enikku"),
        (Lang::Mr, "किती", "kiti"),
        (Lang::Bn, "ভালো", "bhalo"),
        (Lang::Gu, "કેટલા", "keTlaa"),
        (Lang::Pa, "ਪੱਕਾ", "pakkaa"),
        (Lang::Od, "କେତେ", "kete"),
        (Lang::Kn, "ಬಸ್ stop ೧೫೦", "bas stop 150"),
    ];
    for (lang, text, want) in cases {
        assert_eq!(roman(text, lang), want, "{text}");
    }
}
