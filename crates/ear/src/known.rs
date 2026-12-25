//! Pairs of real words that sound alike, such as village and lizard. Speech-to-text
//! repairs these most: both make sense, and one is said more often.
//!
//! `known.txt` is made from the content of the game by `lab/bench/known.py`.

use crate::Lang;

const PAIRS: &str = include_str!("known.txt");

fn code(lang: Lang) -> &'static str {
    match lang {
        Lang::Kn => "kn-IN",
        Lang::Hi => "hi-IN",
        Lang::Ta => "ta-IN",
        Lang::Te => "te-IN",
        Lang::Ml => "ml-IN",
        Lang::Mr => "mr-IN",
        Lang::Bn => "bn-IN",
        Lang::Gu => "gu-IN",
        Lang::Pa => "pa-IN",
        Lang::Od => "od-IN",
        Lang::En => "en-IN",
        Lang::Ne => "ne-IN",
        Lang::Kok => "kok-IN",
        Lang::Mai => "mai-IN",
        Lang::Doi => "doi-IN",
        Lang::Brx => "brx-IN",
        Lang::Sa => "sa-IN",
        Lang::As => "as-IN",
        Lang::Sd => "sd-IN",
        Lang::Sat => "sat-IN",
        Lang::Mni => "mni-IN",
        Lang::Ur => "ur-IN",
        Lang::Ks => "ks-IN",
    }
}

/// The real words that a learner can say in place of `word`. Most words have none.
pub fn known(word: &str, lang: Lang) -> Vec<&'static str> {
    let of_line = |line: &'static str| {
        let mut parts = line.split(' ');
        let (of, a, b) = (parts.next()?, parts.next()?, parts.next()?);
        if of != code(lang) {
            return None;
        }
        if a == word { Some(b) } else if b == word { Some(a) } else { None }
    };
    PAIRS.lines().filter_map(of_line).collect()
}
