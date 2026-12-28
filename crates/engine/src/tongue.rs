//! In which language did the player bargain? The character praises the language of the street, so he must know when he heard it.
//! Speech-to-text writes English in the letters of the street ("200 ಇಸ್ ಟೂ ಮಚ್"), so the script says nothing: the words do.

use std::collections::HashSet;

use serde::{Deserialize, Serialize};
use strict_ear::{roman, rupees, Lang};

use crate::{one_form, spoken_words, Library, Scene};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Tongue {
    /// The language of the street, also with some English in it, as the city speaks.
    #[default]
    Street,
    /// Only a number, a name or a word that every language uses ("OK, 150"), or words that our lists do not know. Nothing to praise
    /// and nothing to tease about.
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
    "ato", "oto", "auto", "bas", "bus", "mitar", "meter", "takshi", "taksi", "taxi", "oke", "ok", "okey", "okay", "oki", "halo", "helo", "plis", "palis", "pilis",
    "tenks", "tainks", "tyanks", "sar", "sir", "bro", "bradar", "piradar", "brother", "student", "studant", "studend", "satudaint", "rupis", "rubis", "rupes", "rs",
    "metro", "stand", "traphik", "trafik",
];

/// One rough way to write a word: no length, no doubling, no curl and no puff, z as s, and the flapped r of Hindi as d.
fn fold(word: &str, lang: Lang) -> String {
    let sound = if word.is_ascii() { word.to_lowercase() } else { roman(word, lang).replace('R', "d").to_lowercase() };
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

/// Is this no more than a breath: "haa", "hmm", "uum"? On 28 Dec 2026 Saaras wrote a sigh as the Hindi word for yes.
pub fn only_a_breath(text: &str, lang: Lang) -> bool {
    let mut sounds = spoken_words(text).map(|w| fold(w, lang)).peekable();
    let breath = |s: String| {
        let vowels = s.split(|c| !"aeiou".contains(c)).filter(|v| !v.is_empty()).count();
        vowels <= 1 && s.chars().all(|c| "aeiouhmn".contains(c))
    };
    sounds.peek().is_some() && sounds.all(breath)
}

impl Library {
    /// `text` is what speech-to-text wrote for words of the player's own. Only words of our lists decide. The model was asked too, on
    /// 28 Dec 2026: it called all 9 lines in Kannada, Tamil, Hindi, Telugu, Malayalam, Bengali and Marathi another language.
    pub fn tongue(&self, scene: &Scene, text: &str) -> Tongue {
        self.tongue_and_english(scene, text).0
    }

    /// Is it English, in whatever letters?
    pub fn in_english(&self, scene: &Scene, text: &str) -> bool {
        self.tongue_and_english(scene, text).1
    }

    fn tongue_and_english(&self, scene: &Scene, text: &str) -> (Tongue, bool) {
        let lang = scene.lang;
        let names: Vec<&str> = scene.keyterms.iter().filter(|t| t.is_ascii()).chain(&scene.want.words).flat_map(|w| spoken_words(w)).collect();
        // The words of our lines in one language, hers and his.
        let lines = |lang: Lang| {
            let scenes = self.scenes.iter().filter(move |s| s.lang == lang);
            scenes.flat_map(|s| s.hints.iter().map(|h| &h.text).chain(s.lines.values().flatten().map(|l| &l.text))).flat_map(|l| spoken_words(l))
        };
        let folded = |lang: Lang| lines(lang).map(|w| fold(w, lang)).collect::<HashSet<String>>();
        let ours = folded(lang);
        let (mut street, mut english, mut maybe, mut new) = (0, 0, vec![], vec![]);
        let text = one_form(text);
        for word in spoken_words(&text) {
            // The name of the place is the same in every language, and so is a price.
            if !word.chars().any(char::is_alphabetic) || rupees(word, lang).is_some() || crate::understand::is_rupees(word, lang) || names.contains(&word) {
                continue;
            }
            let sound = fold(word, lang);
            let is = |list: &[&str]| list.contains(&sound.as_str()) || (word.is_ascii() && list.contains(&word.to_lowercase().as_str()));
            match () {
                _ if is(EVERYWHERE) => {}
                // Nobody writes a street language in Latin letters here: speech-to-text does that for English only.
                _ if is(ENGLISH) || (word.is_ascii() && !is(MAYBE_ENGLISH)) => english += 1,
                _ if is(MAYBE_ENGLISH) => maybe.push(sound),
                _ if ours.contains(&sound) || crate::understand::plain_word(word, lang) => street += 1,
                _ => new.push(sound),
            }
        }
        // "Kya aap ... hai?" can contain a shared word like "samosa". The general match
        // below ignores short words like "aap" (folded to "ap"). Require all three together.
        if lang != Lang::Hi && street <= 1 && english == 0 && ["ap", "kya", "hai"].iter().all(|word| new.iter().any(|w| w == word)) {
            return (Tongue::Other, false);
        }
        // Words of the street with some English in between are how the city speaks.
        if street > 0 {
            return (Tongue::Street, false);
        }
        if english > 0 && english + maybe.len() >= 2 && english + maybe.len() > new.len() {
            return (Tongue::Other, true);
        }
        // Hindi in Bengaluru, in Kannada letters: three words, and most of them, are words of our lines in one other language.
        let all: Vec<&String> = new.iter().chain(&maybe).collect();
        let mut langs: Vec<Lang> = self.scenes.iter().map(|s| s.lang).filter(|l| *l != lang).collect();
        langs.dedup();
        let other = all.len() >= 3 && langs.into_iter().any(|l| {
            let theirs = folded(l);
            let there = all.iter().filter(|w| w.len() >= 3 && theirs.contains(**w)).count();
            there >= 3 && there * 2 > all.len() + english
        });
        (if other { Tongue::Other } else { Tongue::Plain }, false)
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
