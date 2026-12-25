//! What is set by hand for one language. Each setting was chosen on the tuning people
//! of that language (`lab/human/tune`), and says what it is for.

use crate::Lang;

pub(crate) struct Settings {
    /// Where a cut runs on into the next word, the last vowel may be another one. The
    /// south needs this: "haaLu aagide" is said "haaLaagide". In Hindi it hid "mẽ"
    /// (in) said as "maĩ" (I): only the length of that vowel is forgiven there.
    pub vowels_melt: bool,
    /// The vowel of a word of one akshara can be a slip. In a longer word the last
    /// vowel is grammar, and the ear does not judge it. When the whole line wrote the right
    /// word, such a slip is only a question ([`crate::Proof::Alone`]), also when three listens agree.
    pub judge_tiny_words: bool,
    /// Before s and sh, a nasal vowel and a vowel with n are two spellings of one
    /// word: इंसान and इनसान.
    pub nasal_or_n: bool,
}

pub(crate) fn settings(lang: Lang) -> Settings {
    let hindi = lang == Lang::Hi;
    Settings { vowels_melt: !hindi, judge_tiny_words: hindi, nasal_or_n: hindi }
}
