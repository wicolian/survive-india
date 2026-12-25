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

/// Unicode has two ways to store some letters: whole, or in parts. They look the same on a page, and speech-to-text
/// writes both. A right word must not become a slip because of it, whoever wrote which form.
#[test]
fn a_letter_stored_whole_or_in_parts_is_the_same_letter() {
    // The ear read these as two sounds until 26 Dec 2026.
    let were_two = [
        (Lang::Bn, "\u{9DF}", "\u{9AF}\u{9BC}"),
        (Lang::Hi, "\u{934}", "\u{933}\u{93C}"),
        (Lang::Mr, "\u{934}", "\u{933}\u{93C}"),
    ];
    // These were one sound before that day too.
    let were_one = [
        (Lang::Bn, "\u{9DC}", "\u{9A1}\u{9BC}"),
        (Lang::Bn, "\u{9DD}", "\u{9A2}\u{9BC}"),
        (Lang::Bn, "ক\u{9CB}", "ক\u{9C7}\u{9BE}"),
        (Lang::Bn, "ক\u{9CC}", "ক\u{9C7}\u{9D7}"),
        (Lang::Hi, "\u{929}", "\u{928}\u{93C}"),
        (Lang::Hi, "\u{931}", "\u{930}\u{93C}"),
        (Lang::Hi, "\u{958}", "\u{915}\u{93C}"),
        (Lang::Hi, "\u{959}", "\u{916}\u{93C}"),
        (Lang::Hi, "\u{95A}", "\u{917}\u{93C}"),
        (Lang::Hi, "\u{95B}", "\u{91C}\u{93C}"),
        (Lang::Hi, "\u{95C}", "\u{921}\u{93C}"),
        (Lang::Hi, "\u{95D}", "\u{922}\u{93C}"),
        (Lang::Hi, "\u{95E}", "\u{92B}\u{93C}"),
        (Lang::Hi, "\u{95F}", "\u{92F}\u{93C}"),
        (Lang::Pa, "\u{A33}", "\u{A32}\u{A3C}"),
        (Lang::Pa, "\u{A36}", "\u{A38}\u{A3C}"),
        (Lang::Pa, "\u{A59}", "\u{A16}\u{A3C}"),
        (Lang::Pa, "\u{A5A}", "\u{A17}\u{A3C}"),
        (Lang::Pa, "\u{A5B}", "\u{A1C}\u{A3C}"),
        (Lang::Pa, "\u{A5E}", "\u{A2B}\u{A3C}"),
        (Lang::Od, "\u{B5C}", "\u{B21}\u{B3C}"),
        (Lang::Od, "\u{B5D}", "\u{B22}\u{B3C}"),
        (Lang::Od, "କ\u{B48}", "କ\u{B47}\u{B56}"),
        (Lang::Od, "କ\u{B4B}", "କ\u{B47}\u{B3E}"),
        (Lang::Od, "କ\u{B4C}", "କ\u{B47}\u{B57}"),
        (Lang::Ta, "\u{B94}", "\u{B92}\u{BD7}"),
        (Lang::Ta, "க\u{BCA}", "க\u{BC6}\u{BBE}"),
        (Lang::Ta, "க\u{BCB}", "க\u{BC7}\u{BBE}"),
        (Lang::Ta, "க\u{BCC}", "க\u{BC6}\u{BD7}"),
        (Lang::Te, "క\u{C48}", "క\u{C46}\u{C56}"),
        (Lang::Kn, "ಕ\u{CC0}", "ಕ\u{CBF}\u{CD5}"),
        (Lang::Kn, "ಕ\u{CC7}", "ಕ\u{CC6}\u{CD5}"),
        (Lang::Kn, "ಕ\u{CC8}", "ಕ\u{CC6}\u{CD6}"),
        (Lang::Kn, "ಕ\u{CCA}", "ಕ\u{CC6}\u{CC2}"),
        (Lang::Kn, "ಕ\u{CCB}", "ಕ\u{CC6}\u{CC2}\u{CD5}"),
        (Lang::Ml, "ക\u{D4A}", "ക\u{D46}\u{D3E}"),
        (Lang::Ml, "ക\u{D4B}", "ക\u{D47}\u{D3E}"),
        (Lang::Ml, "ക\u{D4C}", "ക\u{D46}\u{D57}"),
    ];
    for (lang, whole, parts) in were_two.into_iter().chain(were_one) {
        assert!(compare(whole, parts, lang).same(), "{lang:?} meant {whole}, heard in parts");
        assert!(compare(parts, whole, lang).same(), "{lang:?} meant {whole} in parts, heard whole");
    }
}
