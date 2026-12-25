//! The languages that Sarvam hears and does not speak. The player says a phrase and sees what was heard, word by word.
//!
//! Saaras is wrong about 3 to 53 words of 100 here, so nobody is blamed: there is no slip, no score and no price. Two words
//! are the same by the rules of lab/languages/score.py. For the languages whose sounds the strict ear knows, two spellings of
//! one sound are the same word too. The word error of the report does not know that, so it never makes the ear look better.

use serde::{Deserialize, Serialize};
use strict_ear::Lang;
use unicode_normalization::{char::is_combining_mark, UnicodeNormalization};

/// `content/gentle/<lang>.json`, with the numbers of the report.
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct HeardLanguage {
    /// "ks-IN"
    pub lang: String,
    pub name: String,
    pub script: String,
    pub direction: String,
    pub font: String,
    pub phrases: Vec<HeardPhrase>,
    #[serde(skip_deserializing)]
    pub measured: Vec<Measured>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct HeardPhrase {
    pub id: String,
    pub text: String,
    /// How to say it, in the letters a to z, word for word: most people cannot read Ol Chiki or Meetei Mayek.
    pub roman: String,
    pub meaning: String,
}

/// What Saaras did with the voices of real people.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Measured {
    pub word_error: f32,
    pub clips: u32,
    pub words: u32,
    pub set: String,
    pub url: String,
    pub licence: String,
    pub speech: String,
    pub made_by_sarvam: bool,
}

/// One set of lab/languages/report.json.
#[derive(Clone, Debug, Deserialize)]
pub(crate) struct Set {
    lang: String,
    title: String,
    url: String,
    licence: String,
    speech: String,
    #[serde(default)]
    made_by_sarvam: bool,
    clips: u32,
    reference_words: u32,
    /// Empty when the reference text is in doubt.
    word_error: Option<f32>,
}

pub(crate) fn sets(report: &str) -> Result<Vec<Set>, serde_json::Error> {
    #[derive(Deserialize)]
    struct File {
        #[serde(default)]
        sets: Vec<Set>,
    }
    serde_json::from_str::<File>(report).map(|f| f.sets)
}

/// The worst first, so who shows one number shows no flattering one.
pub(crate) fn measured(sets: &[Set], lang: &str) -> Vec<Measured> {
    let one = |s: &Set| {
        Some(Measured {
            word_error: s.word_error?,
            clips: s.clips,
            words: s.reference_words,
            set: s.title.clone(),
            url: s.url.clone(),
            licence: s.licence.clone(),
            speech: s.speech.clone(),
            made_by_sarvam: s.made_by_sarvam,
        })
    };
    let mut all: Vec<Measured> = sets.iter().filter(|s| s.lang == lang).filter_map(one).collect();
    all.sort_by(|a, b| b.word_error.total_cmp(&a.word_error));
    all
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum State {
    Same,
    Else,
    NotCompared,
}

/// Why nobody can compare a word.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum NotCompared {
    /// Saaras wrote a number as digits.
    Digits,
    /// It wrote the word in another script, for example English in Latin letters.
    Script,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct HeardWord {
    pub meant: String,
    pub state: State,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub heard: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub why: Option<NotCompared>,
}

/// A word as it was written, and as it is compared.
struct Token {
    shown: String,
    plain: String,
}

impl Token {
    fn digits(&self) -> bool {
        self.plain.chars().any(char::is_numeric)
    }

    fn script(&self) -> u32 {
        self.plain.chars().find(|c| c.is_alphabetic()).map_or(0, script)
    }

    /// The ear's rules are for letters of one script. A number in digits stays a number that nobody can compare.
    fn same(&self, other: &Token, sounds: Option<Lang>) -> bool {
        let sound_same = |lang| {
            let ear = strict_ear::compare(&self.plain, &other.plain, lang);
            // The ear also lets a whole sound more or less pass, to blame nobody (Konkani तया, वयता). That is another word.
            ear.same() && ear.cost < 1.0
        };
        let letters = !self.digits() && !other.digits() && self.script() == other.script();
        self.plain == other.plain || letters && sounds.is_some_and(sound_same)
    }
}

/// The language for the strict ear, by its code: `None` when the ear does not know its sounds.
fn sounds(lang: &str) -> Option<Lang> {
    serde_json::from_value(lang.into()).ok()
}

/// Each word of the phrase, and the words that belong to none of them. It finds the way with the fewest changes, as the word
/// error of the report does. Of these it takes the one with the most words that are the same, and then the one that puts
/// words of like letters next to each other.
pub fn compare_in(lang: &str, meant: &str, heard: &str) -> (Vec<HeardWord>, Vec<String>) {
    compare_with(sounds(lang), meant, heard)
}

/// The same by the letters alone.
pub fn compare(meant: &str, heard: &str) -> (Vec<HeardWord>, Vec<String>) {
    compare_with(None, meant, heard)
}

fn compare_with(sounds: Option<Lang>, meant: &str, heard: &str) -> (Vec<HeardWord>, Vec<String>) {
    let (a, b) = (tokens(meant), tokens(heard));
    let mut words = Vec::new();
    let mut added = Vec::new();
    let mut gap: Vec<(Option<&Token>, Option<&Token>)> = Vec::new();
    // Where Saaras wrote a number as digits, two words can stand for one or one for two. So nothing in that place counts.
    let mut close = |gap: &mut Vec<(Option<&Token>, Option<&Token>)>, words: &mut Vec<HeardWord>| {
        let digits = gap.iter().any(|(_, h)| h.is_some_and(Token::digits));
        for (m, h) in gap.drain(..) {
            let shown = h.map(|h| h.shown.clone());
            let Some(m) = m else {
                added.extend(shown);
                continue;
            };
            let why = match h {
                _ if digits => Some(NotCompared::Digits),
                Some(h) if h.script() != m.script() => Some(NotCompared::Script),
                _ => None,
            };
            let state = if why.is_some() { State::NotCompared } else { State::Else };
            words.push(HeardWord { meant: m.shown.clone(), state, heard: shown, why });
        }
    };
    for (m, h, same) in pairs(&a, &b, sounds) {
        match (m, h) {
            (Some(m), Some(h)) if same => {
                close(&mut gap, &mut words);
                words.push(HeardWord { meant: m.shown.clone(), state: State::Same, heard: Some(h.shown.clone()), why: None });
            }
            _ => gap.push((m, h)),
        }
    }
    close(&mut gap, &mut words);
    (words, added)
}

/// The words of both sides next to each other, and if they are the same.
fn pairs<'a>(a: &'a [Token], b: &'a [Token], sounds: Option<Lang>) -> Vec<(Option<&'a Token>, Option<&'a Token>, bool)> {
    // Changes, words in the place of others, and letters changed, for the first i and j words.
    type Cost = (u32, u32, u32);
    let letters = |t: &Token| t.plain.chars().count() as u32;
    let mut cost = vec![vec![Cost::default(); b.len() + 1]; a.len() + 1];
    let same: Vec<Vec<bool>> = a.iter().map(|x| b.iter().map(|y| x.same(y, sounds)).collect()).collect();
    let change = |i: usize, j: usize| if same[i][j] { (0, 0, 0) } else { (1, 1, distance(&a[i].plain, &b[j].plain)) };
    let add = |c: Cost, d: Cost| (c.0 + d.0, c.1 + d.1, c.2 + d.2);
    for i in 0..=a.len() {
        for j in 0..=b.len() {
            let mut ways = Vec::with_capacity(3);
            if i > 0 && j > 0 {
                ways.push(add(cost[i - 1][j - 1], change(i - 1, j - 1)));
            }
            if i > 0 {
                ways.push(add(cost[i - 1][j], (1, 0, letters(&a[i - 1]))));
            }
            if j > 0 {
                ways.push(add(cost[i][j - 1], (1, 0, letters(&b[j - 1]))));
            }
            cost[i][j] = ways.into_iter().min().unwrap_or_default();
        }
    }
    let (mut i, mut j) = (a.len(), b.len());
    let mut way = Vec::new();
    while i > 0 || j > 0 {
        let here = cost[i][j];
        if i > 0 && j > 0 && here == add(cost[i - 1][j - 1], change(i - 1, j - 1)) {
            (i, j) = (i - 1, j - 1);
            way.push((Some(&a[i]), Some(&b[j]), same[i][j]));
        } else if i > 0 && here == add(cost[i - 1][j], (1, 0, letters(&a[i - 1]))) {
            i -= 1;
            way.push((Some(&a[i]), None, false));
        } else {
            j -= 1;
            way.push((None, Some(&b[j]), false));
        }
    }
    way.reverse();
    way
}

fn distance(a: &str, b: &str) -> u32 {
    let b: Vec<char> = b.chars().collect();
    let mut row: Vec<u32> = (0..=b.len() as u32).collect();
    for (i, x) in a.chars().enumerate() {
        let mut last = std::mem::replace(&mut row[0], i as u32 + 1);
        for (j, y) in b.iter().enumerate() {
            let change = last + (x != *y) as u32;
            last = row[j + 1];
            row[j + 1] = change.min(last + 1).min(row[j] + 1);
        }
    }
    row[b.len()]
}

/// Speech-to-text writes a letter with a dot below now as one sign and now as two: य़, ড়, ଢ଼, ਫ਼. Two forms of one word must
/// never look like two words. NFC always gives the letter and its dot for these, and all our own files are written so.
pub fn one_form(text: &str) -> String {
    text.nfc().collect()
}

/// Marks without a sound: joiners and other invisible ones, and the apostrophe and the avagraha inside a word.
fn silent(c: char) -> bool {
    matches!(c, '\u{200b}'..='\u{200f}' | '\u{2060}' | '\u{feff}' | '\'' | '\u{2019}' | '\u{02bc}' | '\u{093d}')
}

/// Every mark that is no letter, no sign of a letter and no digit ends a word: the marks of all scripts.
fn tokens(text: &str) -> Vec<Token> {
    let text = one_form(text);
    let part = |c: char| silent(c) || c.is_alphanumeric() || is_combining_mark(c);
    let all = text.split(|c| !part(c)).map(|w| Token { shown: w.into(), plain: plain(w) });
    all.filter(|t| !t.plain.is_empty()).collect()
}

fn plain(word: &str) -> String {
    let word = word.to_lowercase();
    let word = word.chars().filter(|c| !silent(*c));
    let arabic = |c: char| ('\u{0600}'..='\u{06ff}').contains(&c);
    if !word.clone().any(arabic) {
        return word.collect();
    }
    // Urdu, Kashmiri and Sindhi write their vowel marks or leave them out. The madda and the hamza belong to the letter.
    let letters = word.nfd().filter(|c| !is_combining_mark(*c) || matches!(c, '\u{0653}' | '\u{0654}'));
    letters.nfc().map(|c| match c {
        'ي' | 'ى' => 'ی',
        'ك' => 'ک',
        // ھ is another letter: it makes the sound before it a breathed one.
        'ه' | 'ة' | 'ۂ' => 'ہ',
        'أ' | 'إ' | 'ٱ' => 'ا',
        c => c,
    }).collect()
}

fn script(c: char) -> u32 {
    match c as u32 {
        0..=0x024f => 1,
        0x0600..=0x06ff | 0x0750..=0x077f | 0x08a0..=0x08ff | 0xfb50..=0xfdff | 0xfe70..=0xfeff => 2,
        // Meetei Mayek has two blocks.
        0xaae0..=0xaaff | 0xabc0..=0xabff => 3,
        // The scripts of India have 128 places each.
        n => n >> 7,
    }
}
