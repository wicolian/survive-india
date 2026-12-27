//! In which language did the player bargain? The character praises the language of the street, so he must know when he heard it.
//! Speech-to-text writes English in the letters of the street ("200 ಇಸ್ ಟೂ ಮಚ್"), so the script says nothing: the words do.

use serde::{Deserialize, Serialize};
use strict_ear::{roman, rupees, Lang};

use crate::{spoken_words, Library, Scene};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Tongue {
    /// The language of the street, also with some English in it, as the city speaks.
    #[default]
    Street,
    /// Only a number, a name or a word that every language uses: "OK, 150". Nothing to praise and nothing to tease about.
    Plain,
    /// English, or another language. He understands it, and it is not the language of the street.
    Other,
}

/// English words as [`fold`] writes them, out of every script. No street language of ours has a word that sounds like one of these.
const ENGLISH: &[&str] = &[
    "mac", "mas", "vil", "uil", "yu", "iu", "for", "vant", "vont", "oyant", "kyan", "kain", "ksan", "giv", "kiv", "hyav", "haiv", "hsav", "dis",
    "onli", "onali", "veri", "eksapensiv", "ekspensiv", "nid", "les", "dont", "from", "fram", "inaf", "enaf", "ridyus", "have", "you", "your", "want", "give", "too",
    "much", "only", "this", "that", "the", "need", "rupes", "please", "price", "take", "make", "what", "how",
];
/// These sound like English and like a word of some street too: "kam" is "come", and "less" in Hindi. One alone proves nothing.
const MAYBE_ENGLISH: &[&str] = &[
    "is", "tu", "to", "ai", "ay", "i", "am", "em", "aim", "aem", "yam", "osam", "e", "a", "pur", "puar", "puvar", "puor", "kam", "far", "par", "go", "ko",
    "kan", "ken", "hav", "hev", "da", "di", "tis", "mai", "may", "my", "nat", "not", "vat", "vot", "pe", "pay", "tek", "mani", "hau", "no", "yes", "es", "it", "dyat",
    "dat", "ol", "al", "ar", "are", "vi", "we", "and", "end", "gud", "god", "but", "bat", "in", "an", "me", "mi", "can", "wil", "will", "come", "vel", "sar", "do", "du",
];
/// English words that every street uses.
const EVERYWHERE: &[&str] = &[
    "ato", "oto", "auto", "bas", "bus", "mitar", "meter", "takshi", "taksi", "taxi", "oke", "ok", "okey", "okay", "oki", "halo", "helo", "hai", "bai", "plis", "palis", "pilis",
    "tenks", "tainks", "tyanks", "sar", "sir", "bro", "bradar", "piradar", "brother", "student", "studant", "studend", "satudaint", "rupis", "rubis", "rupes", "rs",
    "metro", "stand", "traphik", "trafik",
];

/// One rough way to write a word: no length, no doubling, no curl and no puff, and z as s.
fn fold(word: &str, lang: Lang) -> String {
    let sound = if word.is_ascii() { word.to_lowercase() } else { roman(word, lang).to_lowercase() };
    let mut out = String::new();
    for c in sound.replace("ph", "f").replace("bh", "v").replace("ch", "c").replace('w', "v").replace(['z', 'j'], "s").chars() {
        // "sh", "th", "dh", "jh": the puff is gone.
        let puff = c == 'h' && out.ends_with(['s', 't', 'd', 'k', 'g']);
        if c.is_alphanumeric() && !puff && !out.ends_with(c) {
            out.push(c);
        }
    }
    // Malayalam and Odia end an English word in a vowel of their own.
    let tail = match lang {
        Lang::Ml => "u",
        Lang::Od => "a",
        _ => return out,
    };
    match out.strip_suffix(tail) {
        Some(short) if short.len() > 2 && !word.is_ascii() => short.into(),
        _ => out,
    }
}

impl Library {
    /// `None`: the words alone cannot tell. `text` is what speech-to-text wrote for words of the player's own.
    pub fn tongue(&self, scene: &Scene, text: &str) -> Option<Tongue> {
        let lang = scene.lang;
        let names: Vec<&str> = scene.keyterms.iter().filter(|t| t.is_ascii()).chain(&scene.want.words).flat_map(|w| spoken_words(w)).collect();
        let ours = |word: &str| {
            let scenes = || self.scenes.iter().filter(|s| s.lang == lang);
            let hints = scenes().flat_map(|s| &s.hints).any(|h| spoken_words(&h.text).any(|w| w == word));
            hints || scenes().flat_map(|s| s.lines.values().flatten()).any(|l| spoken_words(&l.text).any(|w| w == word)) || crate::understand::plain_word(word, lang)
        };
        let (mut street, mut english, mut maybe, mut latin, mut unknown) = (0, 0, 0, 0, 0);
        for word in spoken_words(text) {
            // The name of the place is the same in every language, and so is a price.
            if !word.chars().any(char::is_alphabetic) || rupees(word, lang).is_some() || crate::understand::is_rupees(word, lang) || names.contains(&word) {
                continue;
            }
            let sound = fold(word, lang);
            let is = |list: &[&str]| list.contains(&sound.as_str()) || (word.is_ascii() && list.contains(&word.to_lowercase().as_str()));
            match () {
                _ if is(EVERYWHERE) => {}
                _ if is(ENGLISH) => english += 1,
                _ if is(MAYBE_ENGLISH) => maybe += 1,
                _ if word.is_ascii() => latin += 1,
                _ if ours(word) => street += 1,
                _ => unknown += 1,
            }
        }
        // Words of the street with some English in between are how the city speaks.
        match () {
            _ if street > 0 => Some(Tongue::Street),
            _ if english + maybe + latin + unknown == 0 => Some(Tongue::Plain),
            _ if english + latin > 0 && english + maybe + latin >= 2 && english + maybe + latin > unknown => Some(Tongue::Other),
            _ => None,
        }
    }

    /// Does this line speak of the language of the street: "You speak Kannada, so give 180 rupees"?
    pub fn names_the_language(lang: Lang, line: &str) -> bool {
        let names: &[&str] = match lang {
            Lang::Kn => &["ಕನ್ನಡ"],
            Lang::Hi => &["हिंदी", "हिन्दी"],
            Lang::Ta => &["தமிழ"],
            Lang::Te => &["తెలుగు"],
            Lang::Ml => &["മലയാള"],
            Lang::Mr => &["मराठी"],
            Lang::Bn => &["বাংলা"],
            Lang::Gu => &["ગુજરાતી"],
            Lang::Pa => &["ਪੰਜਾਬੀ"],
            Lang::Od => &["ଓଡ଼ିଆ", "ଓଡିଆ"],
            _ => &[],
        };
        names.iter().any(|n| line.contains(n))
    }
}
